import test from "node:test";
import assert from "node:assert/strict";
import { createPhoneHoldManager } from "../src/phone-hold.js";

function makeDb(seed = []) {
  const calls = seed.map((row) => ({ ...row }));
  const db = async (table, params = {}, method = "GET", body = null) => {
    assert.equal(table, "calls");
    let rows = calls.filter((row) => Object.entries(params).every(([key, value]) => {
      if (key === "select" || key === "order" || key === "limit") return true;
      if (key === "id" || key === "chat_id" || key === "status") {
        return String(row[key]) === String(value).replace(/^eq\./, "");
      }
      return true;
    }));
    if (method === "PATCH") {
      rows.forEach((row) => Object.assign(row, body));
    }
    if (params.limit) rows = rows.slice(0, Number(params.limit));
    return rows.map((row) => ({ ...row }));
  };
  return { db, calls };
}

const baseCall = {
  id: "call-1",
  chat_id: "chat-1",
  story_id: "story-1",
  caller_id: null,
  receiver_id: "character-1",
  call_type: "outgoing",
  status: "active",
  started_at: "2026-12-01T10:00:00.000Z",
  context: "initial context",
};

test("hold preserves the original call row and returns it as held", async () => {
  const { db, calls } = makeDb([baseCall]);
  const manager = createPhoneHoldManager({ db });
  const result = await manager.holdCall({ chatId: "chat-1", callId: "call-1" });

  assert.equal(result.ok, true);
  assert.equal(result.call.status, "held");
  assert.equal(calls[0].id, "call-1");
  assert.equal(calls[0].story_id, "story-1");
  assert.equal(calls[0].started_at, baseCall.started_at);
  assert.equal(calls[0].context, "initial context");
});

test("resume reactivates the exact held call", async () => {
  const { db, calls } = makeDb([{ ...baseCall, status: "held" }]);
  const manager = createPhoneHoldManager({ db });
  const result = await manager.resumeCall({ chatId: "chat-1", callId: "call-1" });

  assert.equal(result.ok, true);
  assert.equal(result.call.id, "call-1");
  assert.equal(calls[0].status, "active");
  assert.equal(calls[0].started_at, baseCall.started_at);
});

test("resume refuses to replace another active call", async () => {
  const { db, calls } = makeDb([
    { ...baseCall, id: "active-call", status: "active" },
    { ...baseCall, id: "held-call", status: "held" },
  ]);
  const manager = createPhoneHoldManager({ db });
  const result = await manager.resumeCall({ chatId: "chat-1", callId: "held-call" });

  assert.deepEqual(result, { ok: false, reason: "another_call_is_active" });
  assert.equal(calls.find((row) => row.id === "held-call").status, "held");
});

test("held calls are listed only for their own chat", async () => {
  const { db } = makeDb([
    { ...baseCall, status: "held" },
    { ...baseCall, id: "other-chat-call", chat_id: "chat-2", status: "held" },
  ]);
  const manager = createPhoneHoldManager({ db });
  const rows = await manager.listHeldCalls("chat-1");

  assert.deepEqual(rows.map((row) => row.id), ["call-1"]);
});

test("hold and resume reject missing identifiers without touching storage", async () => {
  let calls = 0;
  const manager = createPhoneHoldManager({ db: async () => { calls += 1; return []; } });

  assert.deepEqual(await manager.holdCall({ chatId: "chat-1" }), {
    ok: false,
    reason: "invalid_arguments",
  });
  assert.deepEqual(await manager.resumeCall({ chatId: "chat-1" }), {
    ok: false,
    reason: "invalid_arguments",
  });
  assert.equal(calls, 0);
});
