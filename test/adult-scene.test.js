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
    sceneStyle: "natural",
  });
  assert.match(rules, /1–3 абзацах/);
  assert.match(rules, /Режим «Естественный»/);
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


test("adult scene style can be selected explicitly", () => {
  const styles = [
    ["auto", /Режим «Автоматически»/],
    ["natural", /Режим «Естественный»/],
    ["bold", /Режим «Раскованный»/],
    ["vulgar", /Режим «Грубый»/],
  ];
  for (const [sceneStyle, expected] of styles) {
    const rules = buildAdultSceneWritingRules({ adultMode: true, sceneStyle });
    assert.match(rules, expected);
  }
});

test("unknown adult scene style safely falls back to automatic", () => {
  const rules = buildAdultSceneWritingRules({ adultMode: true, sceneStyle: "unknown" });
  assert.match(rules, /Режим «Автоматически»/);
});


test("maximum adult settings make every adult character sexually open without implying automatic consent", () => {
  const rules = buildAdultSceneWritingRules({
    adultMode: true,
    characterName: "Алина",
    sceneStyle: "vulgar",
    profanityLevel: "strong",
  });
  assert.match(rules, /каждый совершеннолетний персонаж по умолчанию сексуально раскрепощён/);
  assert.match(rules, /всему составу истории/);
  assert.match(rules, /не должны автоматически стыдиться секса/);
  assert.match(rules, /не означает автоматического согласия/);
});

test("maximum openness is not activated by only one maximum setting", () => {
  const cases = [
    { sceneStyle: "vulgar", profanityLevel: "moderate" },
    { sceneStyle: "bold", profanityLevel: "strong" },
    { sceneStyle: "vulgar", profanityLevel: "strong", adultMode: false },
  ];
  for (const options of cases) {
    const rules = buildAdultSceneWritingRules({ adultMode: true, ...options });
    assert.doesNotMatch(rules, /каждый совершеннолетний персонаж по умолчанию сексуально раскрепощён/);
  }
});

test("Sofia can give direct orders in adult turns without authoring the player's reply",()=>{
  const opts={adultMode:true,characterName:" София ",playerName:"Макс"};
  for(const build of [buildAdultSceneWritingRules,buildAdultSceneTurnInstruction]){
    const prompt=build(opts);
    assert.match(prompt,/прямо командовать игроком/);
    assert.match(prompt,/что именно и как ему сделать/);
    assert.match(prompt,/Реплика Софии не является действием или согласием игрока/);
    assert.doesNotMatch(build({...opts,characterName:"Анна"}),/ПРЯМЫЕ УКАЗАНИЯ СОФИИ/);
    assert.equal(build({...opts,adultMode:false}),"");
  }
});


test("personal maximum changes Sofia's scene style without imposing it on the group",()=>{
 const rules=buildAdultSceneWritingRules({adultMode:true,characterName:"София",personalMaximum:true});
 assert.match(rules,/Режим «Грубый»/);
 assert.match(rules,/только к реплике Софии/);
 assert.doesNotMatch(rules,/всему составу истории/);
 assert.equal(buildAdultSceneWritingRules({adultMode:false,personalMaximum:true}),"");
});
