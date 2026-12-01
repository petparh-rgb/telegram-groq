import test from "node:test";
import assert from "node:assert/strict";
import {
  formatPhoneCallStoryEvent,
  formatPrivatePhoneTranscript,
} from "../src/story-events.js";

test("phone call becomes a persistent story event without leaking its contents", () => {
  const event = formatPhoneCallStoryEvent({
    characterName: "Алина",
    callType: "incoming",
  });
  assert.match(event, /ТЕЛЕФОННЫЙ ЗВОНОК/);
  assert.match(event, /Алина/);
  assert.match(event, /не знают сказанного/);
  assert.match(event, /Не делай вид, что звонка не было/);
  assert.doesNotMatch(event, /секретная фраза/);
});

test("private phone transcript is attributed only to user and called character", () => {
  const transcript = formatPrivatePhoneTranscript("Алина", [
    { speaker_type: "user", content: "Я буду через десять минут." },
    { speaker_type: "character", content: "Хорошо, я тебя жду." },
  ]);
  assert.match(transcript, /Пользователь: Я буду через десять минут/);
  assert.match(transcript, /Алина: Хорошо, я тебя жду/);
  assert.match(transcript, /личное знание только данного персонажа/);
});

test("empty phone transcript remains empty", () => {
  assert.equal(formatPrivatePhoneTranscript("Алина", []), "");
});
