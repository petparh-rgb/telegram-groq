import test from "node:test";
import assert from "node:assert/strict";
import { stripForeignSpeakerLabels } from "../src/reply-isolation.js";

test("removes foreign and player speaker labels with markdown and whitespace variants", () => {
  const raw = "София внимательно посмотрела на Макса.\n\n**Макс:** Я обнял её.\nАнна : Я всё слышала.\nПродолжение от Софии.";
  const result = stripForeignSpeakerLabels(raw, ["Макс", "Анна"], "София");
  assert.doesNotMatch(result, /Макс\s*:/u);
  assert.doesNotMatch(result, /Анна\s*:/u);
  assert.match(result, /София внимательно посмотрела/u);
  assert.match(result, /Продолжение от Софии/u);
});

test("removes own leading label without removing character name in prose", () => {
  assert.equal(stripForeignSpeakerLabels("  **София:** Я пришла.\nСофия улыбнулась.", ["Макс", "Анна"], "София"), "Я пришла.\nСофия улыбнулась.");
});

test("escapes speaker names containing regular-expression punctuation", () => {
  assert.equal(stripForeignSpeakerLabels("**Анна (VIP):** Привет.\nГотово.", ["Анна (VIP)"], "София"), "Готово.");
});
