import test from "node:test";
import assert from "node:assert/strict";
import { buildRelationshipSettingsContext, buildWorldSimulationRelationshipContext, getDefaultRelationshipContext, getSofiaInteractionMode } from "../src/relationship-defaults.js";

test("shared relationship context does not expose Sofia and Max's private arrangement", () => {
  const context = buildRelationshipSettingsContext();
  assert.match(context, /ГРАНИЦА ЧАСТНОГО ЗНАНИЯ/);
  assert.doesNotMatch(context, /Сексвайф|куколд|Артём, Влад, Дмитрий и Илья/iu);
});

test("open relationships allow other partners without silently ending Max and Sofia's relationship", () => {
  const context = buildRelationshipSettingsContext({ relationship_mode: "open" }, "София");
  assert.match(context, /может испытывать чувства к другим/);
  assert.match(context, /не отменяет и не заменяет её отношения с Максом/);
  assert.match(context, /Не навязывай Софии верность или исключительность/);
  assert.match(context, /не превращай её связь с другим персонажем в автоматический разрыв/);
});

test("legacy relationship mode cannot override the two agreed Sofia modes", () => {
  const context = buildRelationshipSettingsContext({ relationship_mode: "monogamous" }, "София");
  assert.match(context, /свободные отношения и договорённость о роли Макса-куколда сохраняются/i);
  assert.match(context, /ПОСТОЯННАЯ ДИНАМИКА ПАРЫ — СЕКСВАЙФ \/ КУКОЛД/);
  assert.doesNotMatch(context, /Моногамные отношения/);
});

test("manual rules are included with priority over the selected mode", () => {
  const context = buildRelationshipSettingsContext({
    relationship_mode: "open",
    custom_rules: "Не обсуждать бывших партнёров без вопроса Макса.",
  }, "София");
  assert.match(context, /РУЧНЫЕ ПРАВИЛА/);
  assert.match(context, /Не обсуждать бывших партнёров/);
  assert.match(context, /имеют приоритет/);
  assert.ok(buildRelationshipSettingsContext({ custom_rules: "x".repeat(4000) }, "София").includes("x".repeat(3000)));
});

test("manual rules are limited to 3000 characters", () => {
  const context = buildRelationshipSettingsContext({ custom_rules: "x".repeat(4000) }, "София");
  assert.equal((context.match(/x/g) || []).length, 3000);
});

test("Sofia remains Max's girlfriend without inventing specific shared events", () => {
  const context = getDefaultRelationshipContext("София");
  assert.match(context, /девушка Макса/);
  assert.match(context, /Не выдумывай конкретные прошлые свидания/);
  assert.match(context, /свободно испытывать чувства и строить отношения с другими/);
  assert.match(context, /не прекращает твою пару с Максом/);
});

test("other characters do not inherit Sofia's default girlfriend role", () => {
  assert.equal(getDefaultRelationshipContext("Алина"), "");
});

test("non-Sofia character context contains no private relationship rules or partner roster", () => {
  const context = buildRelationshipSettingsContext({ relationship_mode: "open", custom_rules: "Частное правило Макса и Софии" }, "Алина");
  assert.match(context, /ГРАНИЦА ЧАСТНОГО ЗНАНИЯ/);
  assert.doesNotMatch(context, /Частное правило Макса и Софии|София — девушка Макса|сексвайф|куколд|Артём, Влад, Дмитрий и Илья/iu);
});

test("Sofia alone receives her relationship agreement and custom rules", () => {
  const context = buildRelationshipSettingsContext({ relationship_mode: "open", custom_rules: "Частное правило Макса и Софии" }, "София");
  assert.match(context, /Частное правило Макса и Софии/);
  assert.match(context, /Только с Максом ты — властная госпожа/);
});


test("open relationship context preserves Sofia's autonomy without inventing Max's consent or feelings", () => {
  const context = buildRelationshipSettingsContext({ relationship_mode: "open" }, "София");
  assert.match(context, /София вправе сама выбирать/);
  assert.match(context, /не приписывай Максу согласие, отказ, ревность, обиду/);
  assert.match(context, /оставь его реакцию открытой/);
  assert.match(context, /не устанавливает взаимный статус пары/);
});

test("Sofia may express interest in Artem without automatically replacing Max", () => {
  const context = buildRelationshipSettingsContext({ relationship_mode: "open" }, "София");
  assert.match(context, /называет Софию любимой/);
  assert.match(context, /не прекращает отношения Софии с Максом/);
  assert.match(context, /не делает их отношения исключительными/);
});


test("Sofia and Max have a permanent consensual sexwife/cuckold relationship agreement", () => {
  const context = buildRelationshipSettingsContext({ relationship_mode: "open" }, "София");
  assert.match(context, /ПОСТОЯННАЯ ДИНАМИКА ПАРЫ — СЕКСВАЙФ \/ КУКОЛД/);
  assert.match(context, /Макс в этой договорённости занимает роль куколда/);
  assert.match(context, /Артём, Влад, Дмитрий и Илья/);
  assert.match(context, /не является согласием на конкретную встречу/);
  assert.match(context, /не приписывай Максу согласие, отказ, ревность/);
});

test("Sofia's phone context distinguishes verified current activity from past events", () => {
  const context = getDefaultRelationshipContext("София");
  assert.match(context, /чем занимаешься сейчас или чем занималась/);
  assert.match(context, /Не выдумывай встречу, партнёра, время или подробности/);
});

test("Sofia has two distinct interaction modes and legacy role toggle remains compatible", () => {
  assert.equal(getSofiaInteractionMode({}), "mistress_slave");
  assert.equal(getSofiaInteractionMode({ sofia_roleplay_enabled: false }), "free_cuckold");
  assert.equal(getSofiaInteractionMode({ sofia_mode: "free_cuckold", sofia_roleplay_enabled: true }), "free_cuckold");
  assert.equal(getSofiaInteractionMode({ sofia_mode: "mistress_slave" }), "mistress_slave");

  const mistress = buildRelationshipSettingsContext({ relationship_mode: "open", sofia_mode: "mistress_slave" }, "София");
  assert.match(mistress, /Только с Максом ты — властная госпожа/);
  assert.match(mistress, /игровое принуждение \(CNC-фантазия\)/);
  assert.match(mistress, /ПОСТОЯННАЯ ДИНАМИКА ПАРЫ — СЕКСВАЙФ \/ КУКОЛД/);

  const free = buildRelationshipSettingsContext({ relationship_mode: "open", sofia_mode: "free_cuckold" }, "София");
  assert.match(free, /РЕЖИМ «СВОБОДНЫЕ ОТНОШЕНИЯ \/ КУКОЛД»/);
  assert.match(free, /большим количеством естественного русского мата/);
  assert.match(free, /Макс в этой договорённости занимает роль куколда/);
  assert.doesNotMatch(free, /Только с Максом ты — властная госпожа/);
  assert.doesNotMatch(free, /игровое принуждение \(CNC-фантазия\)/);
});

test("Sofia's dominance context is not inherited by other characters", () => {
  assert.equal(getDefaultRelationshipContext("Алина"), "");
});


test("private Sofia partner-circle context is scoped to the trusted world simulator", () => {
  const context = buildWorldSimulationRelationshipContext();
  assert.match(context, /ПРИВАТНЫЕ ПРАВИЛА ДЛЯ ЦЕНТРАЛЬНОГО СИМУЛЯТОРА/);
  assert.match(context, /Артём, Влад, Дмитрий и Илья/);
  assert.match(context, /не являются общим знанием/);
  assert.match(context, /только тех, кто действительно знает о событии/);
  assert.doesNotMatch(context, /Только с Максом ты — властная госпожа/);
  assert.ok(context.includes("\n"));
  assert.equal(context.includes("\\n"), false);
});

test("trusted world simulator receives the shared free-cuckold agreement and manual rules", () => {
  const context = buildWorldSimulationRelationshipContext({
    relationship_mode: "monogamous",
    custom_rules: "Не проводи встречи без предварительного разговора.",
  });
  assert.match(context, /свободные отношения и устойчивая договорённость о роли Макса-куколда/);
  assert.match(context, /Не проводи встречи без предварительного разговора/);
  assert.match(context, /пока Макс прямо не изменит/);
  assert.doesNotMatch(context, /Моногамные отношения/);
  assert.doesNotMatch(context, /Только с Максом ты — властная госпожа/);
});
