import test from "node:test";
import assert from "node:assert/strict";
import { buildConversationContinuityRules, buildFollowUpContinuityContext, buildStoryFollowUpContext } from "../src/conversation-continuity.js";

test("follow-up context connects a short question to the previous character statement", () => {
  const context = buildFollowUpContinuityContext({
    latestUserMessage: "Я с ним? Это как?",
    previousCharacterMessage: "В моей фантазии ты и Артём вместе, а я наблюдаю за вами.",
    characterName: "София",
  });
  assert.match(context, /В моей фантазии ты и Артём вместе/);
  assert.match(context, /Я с ним\? Это как\?/);
});

test("story continuity selects the same character's own prior statement", () => {
  const context = buildStoryFollowUpContext([
    { role: "assistant", character_id: "sofia", content: "Я сказала это как фантазию." },
    { role: "assistant", character_id: "artem", content: "Это не моя реплика." },
    { role: "user", content: "Что ты имела в виду?" },
  ], { id: "sofia", name: "София" });
  assert.match(context, /Я сказала это как фантазию/);
  assert.doesNotMatch(context, /Это не моя реплика/);
});

test("continuity rules distinguish statements and fantasies from events", () => {
  const rules = buildConversationContinuityRules();
  assert.match(rules, /не отзывай их молча/i);
  assert.match(rules, /Фантазия остаётся фантазией/i);
  assert.match(rules, /Не отвечай.*шаблонным подтверждением/i);
});


test("only spoken text can be quoted as Max's last line in a scene", async () => {
  const { buildStoryFollowUpContext } = await import("../src/conversation-continuity.js");
  const character = { id: "s", name: "София" };
  const last = {role:"assistant", character_id:"s", content:"Я услышала стук."};
  assert.equal(buildStoryFollowUpContext([last,{role:"user",content:"*София меняет тему.*"}],character), "");
  const mixed = buildStoryFollowUpContext([last,{role:"user",content:"Что случилось? **Это не реплика.**"}],character);
  assert.match(mixed, /Последняя реплика Макс: «Что случилось\?»/);
  assert.doesNotMatch(mixed, /Это не реплика/);
});
