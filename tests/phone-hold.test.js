import test from "node:test";
import assert from "node:assert/strict";
import { createPhoneHoldManager, isPhoneCallExpired, isPhoneCallHandedOffToStory } from "../src/phone-hold.js";

function makeDb(seed = []) {
  const calls = seed.map((row) => ({ ...row }));
  const db = async (table, params = {}, method = "GET", body = null) => {
    assert.equal(table, "calls");
    let rows = calls.filter((row) => Object.entries(params).every(([key, value]) => {
      if (["select", "order", "limit"].includes(key)) return true;
      if (["id", "chat_id", "status"].includes(key)) {
        return String(row[key]) === String(value).replace(/^eq\./, "");
      }
      return true;
    }));
    if (method === "PATCH") rows.forEach((row) => Object.assign(row, body));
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

test("handed-off calls route later text to the story, including after restore", () => {\n  assert.equal(isPhoneCallHandedOffToStory({ storyHandoffStoryId: "story-1" }), true);\n  assert.equal(isPhoneCallHandedOffToStory({ context: "call context\\n[phone_story_handoff:story-1]" }), true);\n  assert.equal(isPhoneCallHandedOffToStory({ callContext: "[phone_story_handoff:story-2]" }), true);\n  assert.equal(isPhoneCallHandedOffToStory({ context: "ordinary call context" }), false);\n  assert.equal(isPhoneCallHandedOffToStory(null), false);\n});\n\ntest("hold preserves the same call, story, participants and transcript reference", async () => {
  const { db, calls } = makeDb([baseCall]);
  const manager = createPhoneHoldManager({ db });
  const result = await manager.holdCall({ chatId: "chat-1", callId: "call-1" });

  assert.equal(result.ok, true);
  assert.equal(result.call.status, "held");
  assert.equal(calls[0].id, "call-1");
  assert.equal(calls[0].story_id, "story-1");
  assert.equal(calls[0].started_at, baseCall.started_at);
  assert.equal(calls[0].context, "initial context");
  assert.ok(calls[0].held_at);
});

test("resume reactivates the exact held call and records a resume timestamp", async () => {
  const { db, calls } = makeDb([{ ...baseCall, status: "held", held_at: "2026-12-02T10:00:00.000Z" }]);
  const manager = createPhoneHoldManager({ db });
  const result = await manager.resumeCall({ chatId: "chat-1", callId: "call-1" });

  assert.equal(result.ok, true);
  assert.equal(result.call.id, "call-1");
  assert.equal(calls[0].status, "active");
  assert.equal(calls[0].started_at, baseCall.started_at);
  assert.ok(calls[0].last_resumed_at);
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

test("resume waits until an incoming call is answered or declined", async () => {
  const { db, calls } = makeDb([
    { ...baseCall, id: "ringing-call", status: "ringing" },
    { ...baseCall, id: "held-call", status: "held" },
  ]);
  const manager = createPhoneHoldManager({ db });
  const result = await manager.resumeCall({ chatId: "chat-1", callId: "held-call" });

  assert.deepEqual(result, { ok: false, reason: "incoming_call_is_ringing" });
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

test("held calls do not expire while active calls expire from last resume time", () => {
  const now = Date.parse("2026-12-04T12:00:00.000Z");
  assert.equal(isPhoneCallExpired({ started_at: "2026-11-01T00:00:00.000Z" }, "held", now), false);
  assert.equal(isPhoneCallExpired({
    started_at: "2026-11-01T00:00:00.000Z",
    last_resumed_at: "2026-12-04T11:00:00.000Z",
  }, "active", now), false);
  assert.equal(isPhoneCallExpired({
    started_at: "2026-11-01T00:00:00.000Z",
    last_resumed_at: "2026-12-03T11:00:00.000Z",
  }, "active", now), true);
});

test("held calls are not confused with ringing timeout", () => {
  const now = Date.parse("2026-12-04T12:00:00.000Z");
  assert.equal(isPhoneCallExpired({ started_at: "2026-12-04T11:00:00.000Z" }, "ringing", now), true);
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
