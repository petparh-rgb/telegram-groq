import test from "node:test";
import assert from "node:assert/strict";
import { createChatLock, assertChatLockActive } from "../src/chat-lock.js";

test("lease rejection prevents subsequent guarded side effects", async () => {
  let acquisitions = 0;
  let released = false;
  let writes = 0;
  let notify;
  const rejected = new Promise(resolve => { notify = resolve; });
  const lock = createChatLock({
    leaseSeconds: 1,
    heartbeatMs: 10,
    acquireTimeoutMs: 2000,
    db: async table => {
      if (table === "rpc/release_bot_chat_lock") {
        released = true;
        return true;
      }
      if (++acquisitions === 1) return true;
      notify();
      return false;
    }
  });
  await assert.rejects(lock("test", async () => {
    assertChatLockActive();
    const keepAlive = setTimeout(() => {}, 2000);
    try {
      await rejected;
    } finally {
      clearTimeout(keepAlive);
    }
    await new Promise(resolve => setTimeout(resolve, 20));
    assertChatLockActive();
    writes++;
  }), /lease was lost/);
  assert.equal(writes, 0);
  assert.equal(released, true);
  assert.doesNotThrow(assertChatLockActive);
});

test("detached work cannot use a lease after its owner exits", async () => {
  let resume;
  const gate = new Promise(resolve => { resume = resolve; });
  let detached;
  const lock = createChatLock({ db: async () => true });
  await lock("test", async () => {
    detached = gate.then(() => assert.throws(assertChatLockActive, /lease was lost/));
  });
  resume();
  await detached;
});

test("release waits for an in-flight renewal", async () => {
  let startRenewal, finishRenewal, finishTask;
  const renewalStarted = new Promise(resolve => { startRenewal = resolve; });
  const renewalGate = new Promise(resolve => { finishRenewal = resolve; });
  const taskGate = new Promise(resolve => { finishTask = resolve; });
  const operations = [];
  let acquisitions = 0;
  const lock = createChatLock({
    leaseSeconds: 1, heartbeatMs: 10, acquireTimeoutMs: 2000,
    db: async endpoint => {
      if (endpoint === "rpc/release_bot_chat_lock") {
        operations.push("released");
        return true;
      }
      if (++acquisitions === 1) return true;
      operations.push("renewal started");
      startRenewal();
      await renewalGate;
      operations.push("renewal completed");
      return true;
    }
  });
  const keepAlive = setTimeout(() => {}, 2000);
  try {
    const running = lock("test", () => taskGate);
    await renewalStarted;
    finishTask();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(operations, ["renewal started"]);
    finishRenewal();
    await running;
    assert.deepEqual(operations, ["renewal started", "renewal completed", "released"]);
  } finally {
    finishTask();
    finishRenewal();
    clearTimeout(keepAlive);
  }
});
