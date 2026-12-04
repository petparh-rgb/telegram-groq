import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSharedWorldDbRequest, getSharedChatCallFilter } from "../src/world-scope.js";

const canonicalChatId = "965384840";
const sharedChatIds = ["965384840", "8881644748"];

test("reads for either authorized account include both legacy chat IDs", () => {
  const result = normalizeSharedWorldDbRequest({
    table: "story_fact_archive",
    params: { chat_id: "eq.8881644748", status: "eq.completed" },
    canonicalChatId,
    sharedChatIds,
  });
  assert.equal(result.params.chat_id, "in.(965384840,8881644748)");
  assert.equal(result.params.status, "eq.completed");
});

test("story reads include legacy rows with no chat ID", () => {
  const result = normalizeSharedWorldDbRequest({
    table: "stories",
    params: { chat_id: "eq.965384840", select: "*" },
    canonicalChatId,
    sharedChatIds,
  });
  assert.equal(result.params.chat_id, undefined);
  assert.equal(result.params.or, "(chat_id.eq.965384840,chat_id.eq.8881644748,chat_id.is.null)");
});

test("writes converge both accounts on the canonical shared world key", () => {
  const result = normalizeSharedWorldDbRequest({
    table: "stories",
    method: "POST",
    body: { chat_id: "8881644748", title: "Shared story" },
    canonicalChatId,
    sharedChatIds,
  });
  assert.deepEqual(result.body, { chat_id: canonicalChatId, title: "Shared story" });
});

test("batch writes and lock RPC arguments use the same canonical world key", () => {
  const rows = normalizeSharedWorldDbRequest({
    table: "story_world_events",
    method: "POST",
    body: [
      { chat_id: "965384840", description: "Public event" },
      { chat_id: "8881644748", description: "Another event" },
    ],
    canonicalChatId,
    sharedChatIds,
  });
  assert.deepEqual(rows.body.map((row) => row.chat_id), [canonicalChatId, canonicalChatId]);

  const lock = normalizeSharedWorldDbRequest({
    table: "rpc/acquire_bot_chat_lock",
    method: "POST",
    body: { p_chat_id: "8881644748", p_lock_token: "token" },
    canonicalChatId,
    sharedChatIds,
  });
  assert.equal(lock.body.p_chat_id, canonicalChatId);
});

test("unrelated Telegram chats are not silently merged into the owner's world", () => {
  const result = normalizeSharedWorldDbRequest({
    table: "stories",
    params: { chat_id: "eq.-1001234567890" },
    body: { chat_id: "-1001234567890" },
    canonicalChatId,
    sharedChatIds,
  });
  assert.equal(result.params.chat_id, "eq.-1001234567890");
  assert.equal(result.body.chat_id, "-1001234567890");
});

test("active story and relationship settings prefer the most recently updated account row", () => {
  for (const table of ["bot_chat_state", "chat_relationship_settings"]) {
    const result = normalizeSharedWorldDbRequest({
      table,
      params: { chat_id: "eq.8881644748", limit: "1" },
      canonicalChatId,
      sharedChatIds,
    });
    assert.equal(result.params.order, "updated_at.desc");
  }
});


test("call routing and pending portrait uploads remain scoped to the originating account", () => {
  for (const table of ["calls", "bot_pending_portrait_uploads"]) {
    const result = normalizeSharedWorldDbRequest({
      table,
      params: { chat_id: "eq.8881644748" },
      method: "POST",
      body: { chat_id: "8881644748", status: "active" },
      canonicalChatId,
      sharedChatIds,
    });
    assert.equal(result.params.chat_id, "eq.8881644748");
    assert.equal(result.body.chat_id, "8881644748");
  }
});

test("character memory can retrieve completed calls from either account without changing call ownership", () => {
  assert.deepEqual(getSharedChatCallFilter("8881644748", sharedChatIds), {
    chat_id: "in.(965384840,8881644748)",
  });
  assert.deepEqual(getSharedChatCallFilter("-100123", sharedChatIds), {
    chat_id: "eq.-100123",
  });
});
