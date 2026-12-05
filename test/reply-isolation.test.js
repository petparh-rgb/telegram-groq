import test from "node:test";
import assert from "node:assert/strict";
import { findForeignSpeakerLabels, stripForeignSpeakerLabels } from "../src/reply-isolation.js";

test("removes complete multi-line foreign speaker blocks and preserves the current character", () => {
  const raw = [
    "София внимательно посмотрела на Макса.",
    "",
    "**Макс:**",
    "Я чувствовал, как она дрожит.",
    "И сделал шаг назад.",
    "",
    "Анна :",
    "Я всё слышала.",
    "",
    "**София:**",
    "Я продолжила разговор.",
  ].join("\n");

  const result = stripForeignSpeakerLabels(raw, ["Макс", "Анна"], "София");
  assert.match(result, /София внимательно посмотрела/u);
  assert.match(result, /Я продолжила разговор/u);
  assert.doesNotMatch(result, /чувствовал/u);
  assert.doesNotMatch(result, /сделал шаг назад/u);
  assert.doesNotMatch(result, /всё слышала/u);
});

test("detects bold and plain foreign speaker labels before output is persisted", () => {
  const raw = "**МАКС:**\nЯ обнял её.\nАнна:\nЯ всё слышала.";
  assert.deepEqual(
    findForeignSpeakerLabels(raw, ["Макс", "Анна", "София"], "София").sort(),
    ["Анна", "Макс"]
  );
});

test("removes an own leading label without removing the character name in prose", () => {
  assert.equal(
    stripForeignSpeakerLabels("  **София:** Я пришла.\nСофия улыбнулась.", ["Макс", "Анна"], "София"),
    "Я пришла.\nСофия улыбнулась."
  );
});

test("accepts bold markers both before and after the speaker name", () => {
  assert.equal(
    stripForeignSpeakerLabels("**София**: Я пришла.\n**Макс:**\nЯ улыбнулся.\n**София:** Я здесь.", ["Макс"], "София"),
    "Я пришла.\nЯ здесь."
  );
});

test("escapes punctuation in speaker names and removes the entire foreign block", () => {
  assert.equal(
    stripForeignSpeakerLabels("**Анна (VIP):** Привет.\nПродолжение Анны.\n**София:** Готово.", ["Анна (VIP)"], "София"),
    "Готово."
  );
});
