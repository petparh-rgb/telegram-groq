import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAdultSceneMemoryRules,
  buildAdultSceneTurnInstruction,
  buildAdultSceneWritingRules,
  getCharacterGenerationBatchSize,
} from "../src/adult-scene.js";

test("adult scenes generate character turns sequentially to preserve shared chronology", () => {
  assert.equal(getCharacterGenerationBatchSize(true), 1);
  assert.equal(getCharacterGenerationBatchSize(false), 2);
});

test("adult scene writing rules are absent when adult mode is disabled", () => {
  assert.equal(buildAdultSceneWritingRules({ adultMode: false }), "");
  assert.equal(buildAdultSceneTurnInstruction({ adultMode: false }), "");
});

test("adult scene rules allow a coherent scene beat without taking control from the player", () => {
  const rules = buildAdultSceneWritingRules({
    adultMode: true,
    characterName: "София",
    playerName: "Макс",
    participantCount: 2,
  });
  assert.match(rules, /1–3 абзацах/);
  assert.match(rules, /ровно два участника/);
  assert.match(rules, /несколько логически связанных действий/);
  assert.match(rules, /Не выдумывай новые действия, мысли, ощущения, реплики или согласие пользователя/);
  assert.match(rules, /согласие и границы всех участников/);
});

test("adult scene turn instruction distinguishes an ongoing scene from a new escalation", () => {
  const instruction = buildAdultSceneTurnInstruction({
    adultMode: true,
    characterName: "София",
    playerName: "Макс",
  });
  assert.match(instruction, /цельный художественный эпизод/);
  assert.match(instruction, /не превращай обычный разговор в эротический автоматически/);
  assert.match(instruction, /Не описывай действия, мысли, чувства, слова или согласие пользователя/);
});

test("mandatory adult contribution cannot silently disappear", () => {
  const instruction = buildAdultSceneTurnInstruction({
    adultMode: true,
    characterName: "Анна",
    playerName: "Макс",
    forceContribution: true,
  });
  assert.match(instruction, /обязательный самостоятельный вклад/);
  assert.match(instruction, /Не возвращай NONE/);
});


test("adult scene memory tracks participants, consent, completed actions, and the handoff point", () => {
  const rules = buildAdultSceneMemoryRules(true);
  assert.match(rules, /фактических участников/);
  assert.match(rules, /желание, фантазию, предложение, вопрос, согласие, отказ/);
  assert.match(rules, /на каком конкретном моменте остановилась сцена/);
  assert.match(rules, /Не выводи согласие, удовольствие, возбуждение, намерение или действие Макса/);
  assert.equal(buildAdultSceneMemoryRules(false), "");
});


test("adult group scenes with more than two participants use a more vulgar register", () => {
  const rules = buildAdultSceneWritingRules({
    adultMode: true,
    characterName: "София",
    playerName: "Макс",
    participantCount: 4,
  });
  assert.match(rules, /больше двух участников/);
  assert.match(rules, /более прямую, раскованную и вульгарную/);
  assert.match(rules, /не превращай каждую реплику в ругань/);
});
