import test from "node:test";
import assert from "node:assert/strict";
import { FREE_CHAT_SCENE, buildFreeChatContext, getFreeChatStoryOwnerChatId, isFreeChatStory } from "../src/free-chat.js";

test("free chat marker is detected without changing ordinary story behavior", () => {
  assert.equal(isFreeChatStory({ scene: FREE_CHAT_SCENE }), true);
  assert.equal(isFreeChatStory({ scene: "A normal story" }), false);
  assert.equal(buildFreeChatContext({ scene: "A normal story" }), "");
});

test("free chat context keeps Sofia's initiative and Max's agency boundary", () => {
  const context = buildFreeChatContext({ scene: FREE_CHAT_SCENE });
  assert.match(context, /обычный личный разговор/);
  assert.match(context, /София может сама проявлять инициативу/);
  assert.match(context, /Не приписывай Максу слова, действия, мысли, чувства, согласие или реакции/);
  assert.match(context, /Не сексуализируй каждую реплику/);
  assert.ok(context.includes("\n"));
  assert.equal(context.includes("\\n"), false);
});

test("free chat reload uses the stored owner chat until shared-world normalization is active", () => {
  assert.equal(getFreeChatStoryOwnerChatId({ chat_id: "8881644748" }, 965384840), "8881644748");
  assert.equal(getFreeChatStoryOwnerChatId({ chat_id: null }, 8881644748), 8881644748);
  assert.equal(getFreeChatStoryOwnerChatId({}, 8881644748), 8881644748);
});
