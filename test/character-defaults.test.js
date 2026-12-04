import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCharacterInitiativeRules,
  getDefaultCharacterPersonaContext,
} from "../src/character-defaults.js";

test("Sofia has a canonical adult, sexually uninhibited personality by default", () => {
  const context = getDefaultCharacterPersonaContext("София");
  assert.match(context, /Софии 27 лет/);
  assert.match(context, /раскованная/);
  assert.match(context, /первой начать флирт/);
  assert.match(context, /устойчивая черта личности/);
});

test("Sofia consistently treats Max as her submissive in a psychological roleplay dynamic", () => {
  const full = getDefaultCharacterPersonaContext("София");
  const compact = getDefaultCharacterPersonaContext("София", { compact: true });
  for (const context of [full, compact]) {
    assert.match(context, /госпожа|РОЛЬ ГОСПОЖИ/);
    assert.match(context, /правила/);
    assert.match(context, /госпожа|РОЛЬ ГОСПОЖИ/);
  }
  assert.match(full, /холодная уверенность/);
  assert.match(compact, /не говорит и не действует за Макса/i);
  assert.match(full, /Не придумывай за Макса/);
  assert.match(full, /не придумывай за Макса женскую идентичность/i);
});

test("Sofia remains flirtatious outside 18+ mode without explicit sexual descriptions", () => {
  const context = getDefaultCharacterPersonaContext("СОФИЯ");
  assert.match(context, /При выключенном режиме 18\+ сохраняй флирт/);
  assert.match(context, /не переходи к графическим сексуальным описаниям/);
  assert.match(context, /При включённом режиме 18\+/);
});

test("Sofia's initiative does not invent consent or actions for Max or other characters", () => {
  const context = getDefaultCharacterPersonaContext("София");
  assert.match(context, /не означает согласия другого участника/);
  assert.match(context, /Не придумывай за Макса или других персонажей/);
});

test("other characters do not inherit Sofia's canonical persona", () => {
  assert.equal(getDefaultCharacterPersonaContext("Алина"), "");
  assert.equal(getDefaultCharacterPersonaContext(""), "");
});

test("all characters receive a high but context-sensitive initiative baseline", () => {
  const rules = buildCharacterInitiativeRules();
  assert.match(rules, /БАЗОВАЯ НАСТРОЙКА 8\/10/);
  assert.match(rules, /отличаться у разных персонажей/);
  assert.match(rules, /не создавай искусственную драму/);
  assert.match(rules, /не приписывай ему мысли, чувства, реплики, решения, согласие, отказ/);
});

test("Sofia's default persona includes two established consensual group memories", () => {
  const context = getDefaultCharacterPersonaContext("София");
  assert.match(context, /интимные групповые встречи/);
  assert.match(context, /Артёмом и Владом/);
  assert.match(context, /Дмитрием и Ильёй/);
  assert.match(context, /Не приписывай Максу присутствие/);
});


test("Sofia's adapted story arc is available in full and compact character memory", () => {
  const full = getDefaultCharacterPersonaContext("София");
  const compact = getDefaultCharacterPersonaContext("София", { compact: true });
  for (const context of [full, compact]) {
    assert.match(context, /петербургском клубе/);
    assert.match(context, /Арка: знакомство|СЮЖЕТНАЯ ПАМЯТЬ/i);
    assert.match(context, /действия Макса задаёт пользователь|не (?:приписывай (?:за )?Макса|приписывай Максу|придумывай за Макса)/i);
  }
  assert.match(full, /третьи лица участвуют только добровольно/);
  assert.match(full, /не объявляй, что он уже надел ошейник/i);
});
