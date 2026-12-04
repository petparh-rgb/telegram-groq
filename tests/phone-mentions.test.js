import test from "node:test";
import assert from "node:assert/strict";
import { buildPhoneMentionContext } from "../src/phone-mentions.js";

const characters = [
  { id: "artem-id", name: "Артём" },
  { id: "sofia-id", name: "София" },
  { id: "darya-id", name: "Дарья" },
];

test("phone mentions in Max and character messages resolve to canonical IDs", () => {
  const context = buildPhoneMentionContext({
    characters,
    callerCharacterId: "sofia-id",
    transcript: [
      { speaker_type: "user", content: "Артём сегодня пьёт чай." },
      { speaker_type: "character", character_id: "sofia-id", content: "Я говорила с Артемом и Дарьей." },
    ],
  });
  assert.match(context, /Артём \[ID: artem-id\]/);
  assert.match(context, /Дарья \[ID: darya-id\]/);
  assert.match(context, /София \[ID: sofia-id\].*Это участник звонка/s);
  assert.match(context, /упомянутый персонаж не становится участником/i);
});

test("phone mention context keeps identity separate from semantic role and presence", () => {
  const context = buildPhoneMentionContext({
    characters,
    transcript: [{ speaker_type: "user", content: "Позови Артёма, он должен поговорить с Софией." }],
  });
  assert.match(context, /ID однозначно определяет личность, но не роль человека/i);
  assert.match(context, /только после отдельного ручного выбора/i);
});

test("ambiguous phone names are not assigned an arbitrary ID", () => {
  const context = buildPhoneMentionContext({
    characters: [
      ...characters,
      { id: "alex-id", name: "Саша" },
      { id: "alexander-id", name: "Александр Саша" },
    ],
    transcript: [{ speaker_type: "user", content: "Саша, ты где?" }],
  });
  assert.match(context, /НЕОДНОЗНАЧНО/);
  assert.match(context, /Не выбирай ID наугад/);
});
