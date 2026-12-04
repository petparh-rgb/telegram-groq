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


test("a single transient heartbeat failure is retried while the lease is still valid", async () => {
  let acquireCalls = 0;
  const db = async (endpoint, _params, method) => {
    assert.equal(method, "POST");
    if (endpoint === "rpc/acquire_bot_chat_lock") {
      acquireCalls += 1;
      if (acquireCalls === 2) throw new Error("temporary network failure");
      return true;
    }
    if (endpoint === "rpc/release_bot_chat_lock") return true;
    throw new Error("Unexpected RPC endpoint");
  };
  const lock = createChatLock({
    db,
    leaseSeconds: 0.2,
    heartbeatMs: 10,
    acquireTimeoutMs: 500,
  });
  let completed = false;
  await lock("chat-transient", async () => {
    await delay(35);
    completed = true;
  });
  assert.equal(completed, true);
  assert.ok(acquireCalls >= 3);
});

test("repeated heartbeat failures mark the lock lost before the lease can expire", async () => {
  let acquireCalls = 0;
  const db = async (endpoint, _params, method) => {
    assert.equal(method, "POST");
    if (endpoint === "rpc/acquire_bot_chat_lock") {
      acquireCalls += 1;
      if (acquireCalls === 1) return true;
      throw new Error("network unavailable");
    }
    if (endpoint === "rpc/release_bot_chat_lock") return true;
    throw new Error("Unexpected RPC endpoint");
  };
  const lock = createChatLock({
    db,
    leaseSeconds: 0.08,
    heartbeatMs: 5,
    acquireTimeoutMs: 300,
  });
  await assert.rejects(
    () => lock("chat-expiring", () => delay(70)),
    /lease was lost/
  );
});
