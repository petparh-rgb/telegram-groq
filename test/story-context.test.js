import test from "node:test";
import assert from "node:assert/strict";
import { formatStoryTranscript } from "../src/story-context.js";

test("keeps speaker identity by character ID even when ID types differ", () => {
  const transcript = formatStoryTranscript(
    [
      { role: "user", content: "Я здесь." },
      { role: "assistant", character_id: 12, content: "Я Алина." },
    ],
    [{ id: "12", name: "Алина" }],
    "Пользователь"
  );

  assert.match(transcript, /Пользователь \[ПОЛЬЗОВАТЕЛЬ\]: Я здесь\./);
  assert.match(transcript, /Алина \[ID: 12\]: Я Алина\./);
});

test("does not silently attribute an unknown character message to another character", () => {
  const transcript = formatStoryTranscript(
    [{ role: "assistant", character_id: "missing-id", content: "Реплика." }],
    [{ id: "known-id", name: "Виктория" }]
  );

  assert.match(transcript, /НЕОПОЗНАННЫЙ УЧАСТНИК/);
  assert.match(transcript, /missing-id/);
  assert.doesNotMatch(transcript, /Виктория/);
});

test("keeps two characters with the same name distinguishable by ID", () => {
  const transcript = formatStoryTranscript(
    [
      { role: "assistant", character_id: "a", content: "Первая." },
      { role: "assistant", character_id: "b", content: "Вторая." },
    ],
    [
      { id: "a", name: "Алина" },
      { id: "b", name: "Алина" },
    ]
  );

  assert.match(transcript, /Алина \[ID: a\]: Первая\./);
  assert.match(transcript, /Алина \[ID: b\]: Вторая\./);
});
