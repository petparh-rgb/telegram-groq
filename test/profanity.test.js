import test from "node:test";
import assert from "node:assert/strict";
import { buildProfanityContext, profanityDictionary } from "../src/profanity.js";

test("profanity guidance is absent outside adult mode", () => {
  assert.equal(buildProfanityContext({ speech_style: "грубая речь" }, false, "strong"), "");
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
  assert.match(prompt, /индивидуальную манеру речи/);
});

test("strong level includes strong and emotional phrases", () => {
  const prompt = buildProfanityContext({ speech_style: "вежливая речь" }, true, "strong");
  assert.match(prompt, /уровень ненормативной лексики: жёсткий/);
  assert.match(prompt, /заебало/);
});

test("unknown level safely falls back to moderate", () => {
  const prompt = buildProfanityContext({}, true, "unknown");
  assert.match(prompt, /уровень ненормативной лексики: умеренный/);
});

test("dictionary has separate lexical categories", () => {
  assert.ok(profanityDictionary.categories.mild.length > 0);
  assert.ok(profanityDictionary.categories.colloquial.length > 0);
  assert.ok(profanityDictionary.categories.strong.length > 0);
  assert.equal(profanityDictionary.usage.adult_mode_only, true);
});
