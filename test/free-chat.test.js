import test from "node:test";
import assert from "node:assert/strict";
import { FREE_CHAT_SCENE, buildFreeChatContext, isFreeChatStory } from "../src/free-chat.js";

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
