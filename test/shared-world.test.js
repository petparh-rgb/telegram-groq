import test from "node:test";
import assert from "node:assert/strict";
import { SHARED_PLAYER_CHAT_IDS, getWorldChatId, getSharedWorldChatFilter } from "../src/shared-world.js";

test("both authorized private accounts resolve to one canonical world chat", () => {
  assert.equal(getWorldChatId("965384840"), "965384840");
  assert.equal(getWorldChatId("8881644748"), "965384840");
  assert.equal(SHARED_PLAYER_CHAT_IDS.size, 2);
});

test("shared world queries include both existing accounts and legacy unscoped stories", () => {
  assert.deepEqual(getSharedWorldChatFilter("8881644748"), {
    or: "(chat_id.eq.965384840,chat_id.eq.8881644748,chat_id.is.null)",
  });
});

test("unrelated chats retain strict chat scoping", () => {
  assert.deepEqual(getSharedWorldChatFilter("-100123"), { chat_id: "eq.-100123" });
  assert.equal(getWorldChatId("-100123"), "-100123");
});
