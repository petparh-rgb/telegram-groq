import test from "node:test";
import assert from "node:assert/strict";
import { stripForeignSpeakerLabels } from "../src/reply-isolation.js";

test("removes complete multiline foreign speaker blocks", () => {
  const raw = [
    "София внимательно посмотрела на Макса.",
    "",
    "**Макс:** Я обнял её.",
    "Я почувствовал, как она дрожит.",
    "",
    "Я отвёл взгляд и сделал шаг назад.",
    "",
    "**София:** Она отступила на шаг.",
    "",
    "Анна : Я всё слышала.",
    "Я подошла к окну.",
    "",
    "**София:** Продолжение сцены от Софии."
  ].join("\n");

  const result = stripForeignSpeakerLabels(raw, ["Макс", "Анна"], "София");
  assert.doesNotMatch(result, /Макс\s*:/u);
  assert.doesNotMatch(result, /Анна\s*:/u);
  assert.doesNotMatch(result, /Я почувствовал, как она дрожит/u);
  assert.doesNotMatch(result, /Я отвёл взгляд и сделал шаг назад/u);
  assert.doesNotMatch(result, /Я подошла к окну/u);
  assert.match(result, /София внимательно посмотрела/u);
  assert.match(result, /Она отступила на шаг/u);
  assert.match(result, /Продолжение сцены от Софии/u);
});

test("ends a foreign block when another explicit speaker label begins", () => {
  const raw = "**Макс:** Я вошёл.\nЯ снял куртку.\n**София:** Она улыбнулась.";
  assert.equal(
    stripForeignSpeakerLabels(raw, ["Макс"], "София"),
    "Она улыбнулась."
  );
});

test("removes own leading label without removing character name in prose", () => {
  assert.equal(
    stripForeignSpeakerLabels("  **София:** Я пришла.\nСофия улыбнулась.", ["Макс", "Анна"], "София"),
    "Я пришла.\nСофия улыбнулась."
  );
});

test("escapes speaker names containing regular-expression punctuation", () => {
  assert.equal(
    stripForeignSpeakerLabels("**Анна (VIP):** Привет.\n\n**София:** Готово.", ["Анна (VIP)"], "София"),
    "Готово."
  );
});
