import test from "node:test";
import assert from "node:assert/strict";
import { getWorldIdFromStory, resolveWorldIdForChat, resolveAllowedWorldAccounts } from "../src/world-id.js";

test("story world identity is distinct from its story identity", () => {
  assert.equal(getWorldIdFromStory({ id: "story-1", world_id: "world-1" }), "world-1");
});

test("world identity fails closed when a story has no world mapping", () => {
  assert.throws(() => getWorldIdFromStory({ id: "story-1" }), /missing world_id/);
});

test("both authorized accounts resolve through explicit world membership", async () => {
  const calls = [];
  const db = async (table, params) => {
    calls.push({ table, params });
    return [{ world_id: "world-uuid" }];
  };

  const first = await resolveWorldIdForChat(db, "965384840");
  const second = await resolveWorldIdForChat(db, "8881644748");

  assert.equal(first, "world-uuid");
  assert.equal(second, "world-uuid");
  assert.deepEqual(calls.map((call) => call.table), ["bot_world_accounts", "bot_world_accounts"]);
  assert.deepEqual(calls.map((call) => call.params.telegram_user_id), ["eq.965384840", "eq.8881644748"]);
});

test("unknown owner chat cannot silently create or select a world", async () => {
  const db = async () => [];
  await assert.rejects(() => resolveWorldIdForChat(db, "123"), /No shared world is registered/);
});

test("group chat IDs cannot accidentally resolve to a private owner world", async () => {
  const db = async () => [];
  await assert.rejects(() => resolveWorldIdForChat(db, "-100123"), /non-private Telegram user ID/);
});

test("operator activity is scoped to allowed accounts registered in the selected world", async () => {
  const allowed = new Set([100, 200, 300]);
  const rows = [
    { world_id: "world-a", telegram_user_id: "100" },
    { world_id: "world-a", telegram_user_id: "300" },
    { world_id: "world-a", telegram_user_id: "400" },
  ];
  const read = async (table, params) => {
    assert.equal(table, "bot_world_accounts");
    assert.equal(params.world_id, "eq.world-a");
    return rows;
  };
  assert.deepEqual(await resolveAllowedWorldAccounts(read, "world-a", 100, allowed), [100, 300]);
  await assert.rejects(resolveAllowedWorldAccounts(read, "world-a", 200, allowed), /not registered/);
  const mixed = async () => [...rows, { world_id: "world-b", telegram_user_id: "200" }];
  await assert.rejects(resolveAllowedWorldAccounts(mixed, "world-a", 100, allowed), /scope/);
});
