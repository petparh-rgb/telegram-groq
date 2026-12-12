import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCharacterInitiativeRules,
  getDefaultCharacterPersonaContext,
} from "../src/character-defaults.js";

test("Sofia's baseline combines warmth with initiative rather than aggressive traits", () => {
  const context = getDefaultCharacterPersonaContext("София");
  assert.match(context, /Софии 27 лет/);
  assert.match(context, /тёплая, внимательная, уверенная и самостоятельная/);
  assert.match(context, /сама проявляет инициативу/);
  assert.match(context, /искренний флирт/);
  assert.doesNotMatch(context, /игру на грани|может быть провокационной/);
});

test("Sofia's base persona does not force the optional mistress role", () => {
  const full = getDefaultCharacterPersonaContext("София");
  const compact = getDefaultCharacterPersonaContext("София", { compact: true });
  for (const context of [full, compact]) {
    assert.doesNotMatch(context, /РОЛЬ ГОСПОЖИ|постоянно госпожа/);
  }
  assert.match(full, /Не придумывай за Макса/);
  assert.match(full, /не придумывай за Макса женскую идентичность/i);
  assert.match(compact, /не говорит и не действует за Макса/i);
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


test("Sofia stays tender in romance until an actual cue changes the tone",()=>{
 for(const compact of [false,true]){
  const tone=getDefaultCharacterPersonaContext("София",{compact});
  assert.match(tone,/с Максом по умолчанию отвечай нежно/);
  assert.match(tone,/реплику или поступок Макса либо другого участника/);
  assert.match(tone,/возвращается к теплу, смягчись/);
  assert.match(tone,/покладистость/iu);
  assert.match(tone,/оставляй выбором, а не поручением/);
 }
});
