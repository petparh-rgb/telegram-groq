import test from "node:test";
import assert from "node:assert/strict";
import { SOFIA_FREE_CHAT_MARKER, SOFIA_FREE_CHAT_TITLE, buildSofiaFreeChatScene, isSofiaFreeChatStory } from "../src/sofia-free-chat.js";

test("Sofia free-chat session is clearly marked as ordinary personal dialogue", () => {
  const scene = buildSofiaFreeChatScene();
  assert.equal(SOFIA_FREE_CHAT_TITLE, "Свободный чат с Софией");
  assert.match(scene, new RegExp(SOFIA_FREE_CHAT_MARKER.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(scene, /обычного личного общения/);
  assert.match(scene, /можешь сама проявлять инициативу/);
  assert.match(scene, /не придумывай за Макса действия, слова, мысли, чувства, решения, согласие или реакции/);
  assert.match(scene, /не превращай каждое сообщение в художественное повествование/);
});

test("only Sofia free-chat stories are classified as free chat", () => {
  assert.equal(isSofiaFreeChatStory({ scene: buildSofiaFreeChatScene() }), true);
  assert.equal(isSofiaFreeChatStory({ scene: "Обычная сюжетная история" }), false);
  assert.equal(isSofiaFreeChatStory(null), false);
});
