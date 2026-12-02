import test from "node:test";
import assert from "node:assert/strict";
import { hasCorruptedUnicode } from "../src/story-output-guard.js";

test("rejects accidental CJK characters in Russian story output", () => {
  assert.equal(hasCorruptedUnicode("лежит в моем обнаженном腕е"), true);
});

test("rejects words with mixed Cyrillic and Latin letters", () => {
  assert.equal(hasCorruptedUnicode('остановимся в отеле "Мелodia"'), true);
});

test("does not reject ordinary Russian text or standalone foreign names", () => {
  assert.equal(hasCorruptedUnicode("Давай остановимся в отеле «Мелодия»."), false);
  assert.equal(hasCorruptedUnicode("Отель Melody расположен рядом."), false);
  assert.equal(hasCorruptedUnicode("Макс, спроси у Артёма."), false);
});

test("handles empty and non-string values safely", () => {
  assert.equal(hasCorruptedUnicode(""), false);
  assert.equal(hasCorruptedUnicode(null), false);
});
