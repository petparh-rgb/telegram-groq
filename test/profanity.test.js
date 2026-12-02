import test from "node:test";
import assert from "node:assert/strict";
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

test("Sofia gets a bolder, more vulgar voice without overriding the selected level", () => {
  const sofia = buildProfanityContext({ name: "София", personality: "сдержанная и интеллигентная" }, true, "strong");
  assert.match(sofia, /ОСОБЕННОСТЬ РЕЧИ СОФИИ/);
  assert.match(sofia, /не изображай постоянно скромную/);
  assert.match(sofia, /не опускай речь ниже него/);
  const mild = buildProfanityContext({ name: "София" }, true, "mild");
  assert.match(mild, /уровень ненормативной лексики: мягкий/);
  assert.match(mild, /не превышай его/);
  assert.doesNotMatch(mild, /пиздец/);
  const other = buildProfanityContext({ name: "Анна" }, true, "strong");
  assert.doesNotMatch(other, /ОСОБЕННОСТЬ РЕЧИ СОФИИ/);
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
