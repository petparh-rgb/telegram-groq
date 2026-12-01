import test from "node:test";
import assert from "node:assert/strict";
import { buildProfanityContext, profanityDictionary } from "../src/profanity.js";

test("profanity guidance is absent outside adult mode", () => {
  assert.equal(buildProfanityContext({ speech_style: "грубая речь" }, false), "");
});

test("restrained character receives only mild vocabulary", () => {
  const prompt = buildProfanityContext({ speech_style: "сдержанная, интеллигентная речь" }, true);
  assert.match(prompt, /Уровень экспрессии: restrained/);
  assert.match(prompt, /блин/);
  assert.doesNotMatch(prompt, /пиздец/);
});

test("expressive character receives stronger vocabulary without forced use", () => {
  const prompt = buildProfanityContext({ personality: "раскованная и эмоциональная" }, true);
  assert.match(prompt, /Уровень экспрессии: expressive/);
  assert.match(prompt, /пиздец/);
  assert.match(prompt, /не обязательные вставки/);
});

test("rough character receives the full strong-language examples", () => {
  const prompt = buildProfanityContext({ speech_style: "грубая, резкая манера" }, true);
  assert.match(prompt, /Уровень экспрессии: rough/);
  assert.match(prompt, /заебало/);
});

test("dictionary has separate lexical categories", () => {
  assert.ok(profanityDictionary.categories.mild.length > 0);
  assert.ok(profanityDictionary.categories.colloquial.length > 0);
  assert.ok(profanityDictionary.categories.strong.length > 0);
  assert.equal(profanityDictionary.usage.adult_mode_only, true);
});
