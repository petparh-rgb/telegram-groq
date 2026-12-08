import test from "node:test";
import assert from "node:assert/strict";
import { createChatLock } from "../src/chat-lock.js";

function makeSharedDatabase() {
  const locks = new Map();

  return async (endpoint, _params, method, body) => {
    assert.equal(method, "POST");
    if (endpoint === "rpc/acquire_bot_chat_lock") {
      const current = locks.get(body.p_chat_id);
      const now = Date.now();
      if (current && current.expiresAt > now && current.token !== body.p_lock_token) {
        return false;
      }
      locks.set(body.p_chat_id, {
        token: body.p_lock_token,
        expiresAt: now + body.p_lease_seconds * 1000,
      });
      return true;
    }

    if (endpoint === "rpc/release_bot_chat_lock") {
      const current = locks.get(body.p_chat_id);
      if (current?.token === body.p_lock_token) {
        locks.delete(body.p_chat_id);
        return true;
      }
      return false;
    }

    throw new Error("Unexpected RPC endpoint");
  };
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("serializes the same Telegram chat across separate bot instances", async () => {
  const db = makeSharedDatabase();
  const lockA = createChatLock({ db });
  const lockB = createChatLock({ db });
  let active = 0;
  let maximumActive = 0;
  const run = (lock, marker) => lock(12345, async () => {
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    await delay(30);
    assert.ok(marker);
    active -= 1;
  });

  await Promise.all([run(lockA, "replica-a"), run(lockB, "replica-b")]);

  assert.equal(maximumActive, 1);
});

test("allows different Telegram chats to proceed independently", async () => {
  const db = makeSharedDatabase();
  const lockA = createChatLock({ db });
  const lockB = createChatLock({ db });
  let active = 0;
  let maximumActive = 0;
  const run = (lock, chatId) => lock(chatId, async () => {
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    await delay(20);
    active -= 1;
  });

  await Promise.all([run(lockA, 100), run(lockB, 200)]);

  assert.equal(maximumActive, 2);
});

test("waits for a crashed owner's lease to expire before timing out", async () => {
  const db = makeSharedDatabase();
  await db("rpc/acquire_bot_chat_lock", {}, "POST", {
    p_chat_id: "stale-chat",
    p_lock_token: "crashed-owner",
    p_lease_seconds: 0.05,
  });

  const lock = createChatLock({
    db,
    leaseSeconds: 0.05,
    heartbeatMs: 10,
    acquireTimeoutMs: 150,
    retryDelayMs: 5,
  });
  let ran = false;

  await lock("stale-chat", async () => {
    ran = true;
  });

  assert.equal(ran, true);
});

test("requires acquisition timeout to exceed the lock lease", () => {
  assert.throws(
    () => createChatLock({
      db: makeSharedDatabase(),
      leaseSeconds: 1,
      acquireTimeoutMs: 1000,
    }),
    /must exceed its lease/
  );
});

test("a stale lock owner cannot release a newer owner's lock", async () => {
  const db = makeSharedDatabase();
  const acquire = async (token) => db("rpc/acquire_bot_chat_lock", {}, "POST", {
    p_chat_id: "chat-1",
    p_lock_token: token,
    p_lease_seconds: 30,
  });
  const release = async (token) => db("rpc/release_bot_chat_lock", {}, "POST", {
    p_chat_id: "chat-1",
    p_lock_token: token,
  });

  assert.equal(await acquire("owner-a"), true);
  assert.equal(await acquire("owner-b"), false);
  assert.equal(await release("owner-a"), true);
  assert.equal(await acquire("owner-b"), true);
  assert.equal(await release("owner-a"), false);
  assert.equal(await acquire("owner-c"), false);
});


test("retries a transient heartbeat transport failure without falsely losing the lease", async () => {
  const baseDb = makeSharedDatabase();
  let acquireCalls = 0;
  const db = async (...args) => {
    if (args[0] === "rpc/acquire_bot_chat_lock") {
      acquireCalls += 1;
      if (acquireCalls === 2) throw new Error("temporary network error");
    }
    return baseDb(...args);
  };
  const lock = createChatLock({
    db,
    leaseSeconds: 1,
    heartbeatMs: 10,
    acquireTimeoutMs: 2500,
  });

  await assert.doesNotReject(() => lock("transient-chat", async () => delay(45)));
  assert.ok(acquireCalls >= 3, "the next heartbeat should retry after a transient error");
});

test("fails the task when the database confirms that the lock lease was lost", async () => {
  const baseDb = makeSharedDatabase();
  let acquireCalls = 0;
  const db = async (...args) => {
    if (args[0] === "rpc/acquire_bot_chat_lock") {
      acquireCalls += 1;
      if (acquireCalls >= 2) return false;
    }
    return baseDb(...args);
  };
  const lock = createChatLock({
    db,
    leaseSeconds: 1,
    heartbeatMs: 10,
    acquireTimeoutMs: 2500,
  });

  await assert.rejects(() => lock("lost-chat", async () => delay(35)), /lease was lost/);
});

test("background try-only lock skips a busy chat without waiting or stealing ownership", async () => {
  const db = makeSharedDatabase();
  const timings = [];
  const lock = createChatLock({ db, onTiming: timing => timings.push(timing) });
  const other = createChatLock({ db });
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const ready = new Promise(resolve => { entered = resolve; });
  const foreground = other("chat", async () => { entered(); await gate; });
  await ready;
  let ran = false;
  try {
    assert.equal(await lock("chat", async () => { ran = true; }, { tryOnly: true }), undefined);
    assert.equal(ran, false);
    assert.equal(timings[0].acquired, false);
    assert.equal(timings[0].holdMs, 0);
  } finally { release(); await foreground; }
  assert.equal(await lock("chat", async () => "done", { tryOnly: true }), "done");
  assert.equal(timings[1].acquired, true);
  assert.ok(timings[1].waitMs >= 0);
  assert.ok(timings[1].holdMs >= 0);
  assert.equal("chatId" in timings[1], false);
});

test("timing callback failures never break a successful lock task or release", async () => {
  const db = makeSharedDatabase();
  const lock = createChatLock({ db, onTiming: () => { throw new Error("telemetry"); } });
  assert.equal(await lock("chat", async () => 42), 42);
  assert.equal(await lock("chat", async () => 43, { tryOnly: true }), 43);
});

test("same-process contention avoids redundant RPCs and still acquires a new token after release",async()=>{
 const base=makeSharedDatabase();
 const acquisitions=[];
 const lock=createChatLock({db:async(...args)=>{
  if(args[0]==="rpc/acquire_bot_chat_lock")acquisitions.push(args[3].p_lock_token);
  return base(...args);
 }});
 let release,entered;
 const gate=new Promise(resolve=>{release=resolve;});
 const ready=new Promise(resolve=>{entered=resolve;});
 const first=lock("chat",async()=>{entered();await gate;});
 await ready;
 let ran=false;
 const next=lock("chat",async()=>{ran=true;return "next";});
 try{
  assert.equal(await lock("chat",async()=>assert.fail("busy background ran"),{tryOnly:true}),undefined);
  await delay(20);
  assert.equal(ran,false);
  assert.equal(acquisitions.length,1);
 }finally{release();await first;}
 assert.equal(await next,"next");
 assert.equal(acquisitions.length,2);
 assert.notEqual(acquisitions[0],acquisitions[1]);
});

test("local release failure does not grant ownership without a successful RPC",async()=>{
 const base=makeSharedDatabase();
 let failRelease=true,attempts=0;
 const lock=createChatLock({
  db:async(...args)=>{
   if(args[0]==="rpc/acquire_bot_chat_lock")attempts++;
   if(args[0]==="rpc/release_bot_chat_lock"&&failRelease){failRelease=false;throw Error("transport");}
   return base(...args);
  },leaseSeconds:0.15,heartbeatMs:50,acquireTimeoutMs:500,retryDelayMs:5
 });
 await lock("chat",async()=>{});
 assert.equal(await lock("chat",async()=>assert.fail("unreleased token"),{tryOnly:true}),undefined);
 assert.ok(attempts>=2);
 assert.equal(await lock("chat",async()=>42),42);
});
