import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPhoneStoryContinuationPrompt,
  buildPhoneStoryExtractionMessages,
  buildPhoneStoryOpeningPrompt,
  formatPhoneTranscriptForStory,
  parsePhoneStoryExtraction,
} from "../src/phone-to-story.js";

test("phone story extraction preserves the complete ordered call chain and speaker roles", () => {
  const messages = buildPhoneStoryExtractionMessages({
    characterName: "София",
    continuitySummary: "Ранее обсудили кафе.",
    transcript: [
      { speaker_type: "user", content: "Соф, пойдём в кафе." },
      { speaker_type: "character", content: "Давай." },
      { speaker_type: "user", content: "Возьмём детское пиво." },
      { speaker_type: "character", content: "О да, хочу." },
    ],
  });
  assert.equal(messages.length, 2);
  assert.match(messages[0].content, /ясное согласие/);
  assert.match(messages[1].content, /СВОДКА РАННИХ РЕПЛИК/);
  const dialogue = JSON.parse(messages[1].content.split("ПОЛНАЯ ДОСТУПНАЯ ЦЕПОЧКА ЗВОНКА ПО ПОРЯДКУ:\n")[1]);
  assert.deepEqual(dialogue.map((item) => item.speaker), ["Макс", "София", "Макс", "София"]);
  assert.equal(dialogue.length, 4);
});

test("phone story extraction receives only the last three message pairs", () => {
  const transcript = Array.from({ length: 12 }, (_, index) => ({
    speaker_type: index % 2 === 0 ? "user" : "character",
    content: "message-" + (index + 1),
  }));
  const messages = buildPhoneStoryExtractionMessages({
    characterName: "София",
    transcript: transcript.slice(-6),
  });
  const serialized = messages[1].content;
  assert.doesNotMatch(serialized, /message-1\\"/);
  assert.match(serialized, /message-7/);
  assert.match(serialized, /message-12/);
  assert.equal((serialized.match(/"text":/g) || []).length, 6);
});

test("phone story extraction parser keeps only validated fields and clears unaccepted plans", () => {
  const parsed = parsePhoneStoryExtraction(JSON.stringify({
    title: "Кафе",
    accepted_plan: false,
    place: "Кафе",
    purpose: "Пиво",
    timing: "вечером",
    public_setup: "Разговор закончился на теме совместного отдыха.",
    opening_moment: "После завершения звонка.",
  }));
  assert.equal(parsed.accepted_plan, false);
  assert.equal(parsed.place, "");
  assert.equal(parsed.purpose, "");
  assert.equal(parsed.timing, "");
});

test("phone story extraction rejects malformed or incomplete output", () => {
  assert.throws(() => parsePhoneStoryExtraction("not json"));
  assert.throws(() => parsePhoneStoryExtraction(JSON.stringify({ title: "x" })));
});

test("opening prompt tells invited characters only the shared invitation details", () => {
  const prompt = buildPhoneStoryOpeningPrompt({
    callerName: "София",
    extraction: {
      accepted_plan: true,
      public_setup: "Макс и София договорились встретиться в кафе и выпить детского пива.",
      place: "кафе",
      purpose: "выпить детского пива",
      timing: "",
      opening_moment: "Они уже встретились за столиком.",
    },
    additionalCharacters: [{ name: "Артём" }],
  });
  assert.match(prompt, /София/);
  assert.match(prompt, /Артём/);
  assert.match(prompt, /не слышали звонок/);
  assert.match(prompt, /Не пиши за него/);
});

test("transcript formatter ignores empty messages and bounds message size", () => {
  const result = formatPhoneTranscriptForStory([
    { speaker_type: "user", content: "" },
    { speaker_type: "character", content: "x".repeat(2000) },
  ], "София");
  assert.equal(result.length, 1);
  assert.equal(result[0].speaker, "София");
  assert.equal(result[0].text.length, 1800);
});

test("continuation prompt extends an existing scene and introduces selected characters without replaying the opening", () => {
  const prompt = buildPhoneStoryContinuationPrompt({
    callerName: "София",
    extraction: {
      accepted_plan: true,
      public_setup: "Макс и София договорились встретиться в кафе.",
      place: "кафе",
      purpose: "выпить пива",
      timing: "",
    },
    additionalCharacters: [{ name: "Артём" }],
  });
  assert.match(prompt, /уже идущую историю/i);
  assert.match(prompt, /не начинай уже идущую сцену заново/);
  assert.match(prompt, /Артём/);
  assert.match(prompt, /не слышали звонок/);
});
