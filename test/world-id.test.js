import test from "node:test";
import assert from "node:assert/strict";
import { getWorldIdFromStory, resolveWorldIdForChat } from "../src/world-id.js";

test("story world identity is distinct from its story identity", () => {
  assert.equal(getWorldIdFromStory({ id: "story-1", world_id: "world-1" }), "world-1");
});

test("world identity fails closed when a story has no world mapping", () => {
  assert.throws(() => getWorldIdFromStory({ id: "story-1" }), /missing world_id/);
});

test("both authorized accounts resolve through the same canonical owner key", async () => {
  const calls = [];
  const db = async (table, params) => {
    calls.push({ table, params });
    return [{ id: "world-uuid" }];
  };
  const resolveScope = (chatId) => ["965384840", "8881644748"].includes(String(chatId))
    ? "965384840"
    : String(chatId);

  const first = await resolveWorldIdForChat(db, "965384840", resolveScope);
  const second = await resolveWorldIdForChat(db, "8881644748", resolveScope);

  assert.equal(first, "world-uuid");
  assert.equal(second, "world-uuid");
  assert.deepEqual(calls.map((call) => call.params.owner_chat_id), ["eq.965384840", "eq.965384840"]);
});

test("unknown owner chat cannot silently create or select a world", async () => {
  const db = async () => [];
  await assert.rejects(() => resolveWorldIdForChat(db, "123"), /No shared world is registered/);
});
