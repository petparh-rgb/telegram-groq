import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {buildPhoneAdultContext} from "../src/phone.js";
import {
  buildNarrationProfanityContext,
  buildProfanityContext,
  profanityDictionary,
} from "../src/profanity.js";

test("profanity guidance is absent outside adult mode", () => {
  assert.equal(buildProfanityContext({ speech_style: "грубая речь" }, false, "strong"), "");
  assert.equal(buildNarrationProfanityContext(false, "strong"), "");
});

test("mild level supplies only mild vocabulary", () => {
  const prompt = buildProfanityContext({ speech_style: "сдержанная, интеллигентная речь" }, true, "mild");
  assert.match(prompt, /уровень ненормативной лексики: мягкий/);
  assert.match(prompt, /блин/);
  assert.doesNotMatch(prompt, /пиздец/);
});

test("moderate level includes mild and colloquial vocabulary", () => {
  const prompt = buildProfanityContext({}, true, "moderate");
  assert.match(prompt, /уровень ненормативной лексики: умеренный/);
  assert.match(prompt, /блин/);
  assert.match(prompt, /чёрт/);
});

test("expressive level includes stronger vocabulary", () => {
  const prompt = buildProfanityContext({ personality: "спокойная" }, true, "expressive");
  assert.match(prompt, /уровень ненормативной лексики: выраженный/);
  assert.match(prompt, /пиздец/);
  assert.match(prompt, /Индивидуальный стиль персонажа/);
});

test("strong level includes strong and emotional phrases", () => {
  const prompt = buildProfanityContext({ speech_style: "вежливая речь" }, true, "strong");
  assert.match(prompt, /уровень ненормативной лексики: жёсткий/);
  assert.match(prompt, /заебало/);
  assert.match(prompt, /хуесос/);
  assert.match(prompt, /ебанутый/);
  assert.match(prompt, /не смягчай обсценную лексику/);
});

test("Artem and Dmitry always use maximum profanity in adult mode", () => {
  for (const name of ["Артём", "Дмитрий", "артем", "ДМИТРИЙ"]) {
    const prompt = buildProfanityContext({ name, personality: "сдержанный и интеллигентный" }, true, "mild");
    assert.match(prompt, /уровень ненормативной лексики: жёсткий/);
    assert.match(prompt, /ОСОБЕННОСТЬ РЕЧИ/);
    assert.match(prompt, /максимально грубый, матерный и вульгарный стиль/);
    assert.match(prompt, /не позволяй прежнему описанию его сдержанности/);
    assert.match(prompt, /пиздец/);
  }
});

test("Artem and Dmitry maximum profanity remains adult-mode only", () => {
  assert.equal(buildProfanityContext({ name: "Артём" }, false, "strong"), "");
  assert.equal(buildProfanityContext({ name: "Дмитрий" }, false, "strong"), "");
});

test("maximum character profile does not change profanity level for other characters", () => {
  const prompt = buildProfanityContext({ name: "Влад" }, true, "mild");
  assert.match(prompt, /уровень ненормативной лексики: мягкий/);
  assert.doesNotMatch(prompt, /ОСОБЕННОСТЬ РЕЧИ/);
});

test("unknown level safely falls back to moderate", () => {
  const prompt = buildProfanityContext({}, true, "unknown");
  assert.match(prompt, /уровень ненормативной лексики: умеренный/);
});

test("narration uses the selected level independently of character voice", () => {
  const mild = buildNarrationProfanityContext(true, "mild");
  const strong = buildNarrationProfanityContext(true, "strong");
  assert.match(mild, /уровень ненормативной лексики: мягкий/);
  assert.match(mild, /блин/);
  assert.doesNotMatch(mild, /пиздец/);
  assert.match(strong, /уровень ненормативной лексики: жёсткий/);
  assert.match(strong, /пиздец/);
  assert.match(strong, /без исключений/);
  assert.match(strong, /НЕ зависит от характера/);
});

test("unknown narration level safely falls back to moderate", () => {
  const prompt = buildNarrationProfanityContext(true, "unknown");
  assert.match(prompt, /уровень ненормативной лексики: умеренный/);
});

test("dictionary has separate lexical categories", () => {
  assert.ok(profanityDictionary.categories.mild.length > 0);
  assert.ok(profanityDictionary.categories.colloquial.length > 0);
  assert.ok(profanityDictionary.categories.strong.length > 0);
  assert.ok(profanityDictionary.categories.extreme.length > 0);
  assert.equal(profanityDictionary.usage.adult_mode_only, true);
});

test("Sofia speaks without default shyness in adult scenes and uses strong phrasing only at expressive levels", () => {
  const sofia = { name: "София" };
  assert.equal(buildProfanityContext(sofia, false, "strong"), "");
  for (const level of ["mild", "moderate", "expressive", "strong"]) {
    const prompt = buildProfanityContext(sofia, true, level);
    assert.match(prompt, /без автоматического смущения/);
    assert.match(prompt, /без ругани в его адрес и без приказов/);
    assert.equal(prompt.includes("уместный мат в самой реплике Софии"), ["expressive", "strong"].includes(level));
  }
  assert.doesNotMatch(buildProfanityContext({name:"Влад"}, true, "expressive"), /без автоматического смущения/);
});

test("the saved adult character preference applies to Sofia in group scenes and calls, not to the narrator or other speakers",()=>{
 const sofia={id:citySofiaId,name:"София",age:"28"};
 assert.match(buildProfanityContext(sofia,true,"mild"),/уровень ненормативной лексики: жёсткий/);
 assert.match(buildProfanityContext(sofia,true,"mild"),/охуеть/);
 assert.match(buildProfanityContext(sofia,true,"mild"),/не подменяй его расплывчатым/);
 assert.equal(buildProfanityContext(sofia,false,"strong"),"");
 assert.match(buildPhoneAdultContext(sofia,"moderate"),/уровень ненормативной лексики: жёсткий/);
 assert.match(buildProfanityContext({...sofia,id:"another-sofia"},true,"moderate"),/уровень ненормативной лексики: умеренный/);
 assert.match(buildProfanityContext({...sofia,age:"17"},true,"moderate"),/уровень ненормативной лексики: умеренный/);
 assert.match(buildNarrationProfanityContext(true,"mild"),/уровень ненормативной лексики: мягкий/);
});
