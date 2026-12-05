import test from "node:test";
import assert from "node:assert/strict";
import { stripForeignSpeakerLabels } from "../src/reply-isolation.js";

test("removes complete multiline foreign and player speaker blocks", () => {
  const raw = [
    "София внимательно посмотрела на Макса.",
    "",
    "**Макс:** Я обнял её.",
    "Я почувствовал, как она дрожит.",
    "Анна : Я всё слышала.",
    "И добавила ещё одну реплику.",
    "**София:** Я перевела взгляд на Анну.",
    "Продолжение от Софии.",
  ].join("\n");

  const result = stripForeignSpeakerLabels(raw, ["Макс", "Анна"], "София");
  assert.doesNotMatch(result, /Макс\s*:/u);
  assert.doesNotMatch(result, /Анна\s*:/u);
  assert.doesNotMatch(result, /обнял/u);
  assert.doesNotMatch(result, /почувствовал/u);
  assert.doesNotMatch(result, /всё слышала/u);
  assert.doesNotMatch(result, /добавила ещё одну реплику/u);
  assert.match(result, /София внимательно посмотрела/u);
  assert.match(result, /Я перевела взгляд на Анну/u);
  assert.match(result, /Продолжение от Софии/u);
});

test("removes own leading label without removing character name in prose", () => {
  assert.equal(
    stripForeignSpeakerLabels("  **София:** Я пришла.\nСофия улыбнулась.", ["Макс", "Анна"], "София"),
    "Я пришла.\nСофия улыбнулась.",
  );
});

test("resumes output only at the next recognized own speaker block", () => {
  const raw = "**Анна (VIP):** Чужая реплика.\nЕё продолжение.\n**София:** Готово.";
  assert.equal(
    stripForeignSpeakerLabels(raw, ["Анна (VIP)"], "София"),
    "Готово.",
  );
});

test("matches speaker names case-insensitively and normalizes ё", () => {
  const raw = "**МАКС:** Чужой текст.\nПродолжение блока.\n**София:** Всё хорошо.";
  assert.equal(stripForeignSpeakerLabels(raw, ["Макс"], "София"), "Всё хорошо.");
});

test("escapes speaker names containing regular-expression punctuation", () => {
  const raw = "**Анна (VIP):** Привет.\n**София:** Готово.";
  assert.equal(stripForeignSpeakerLabels(raw, ["Анна (VIP)"], "София"), "Готово.");
});
