import test from "node:test";
import assert from "node:assert/strict";
import {
  PHONE_CONTINUITY_SUMMARY_BATCH_SIZE,
  buildPhoneContinuityContext,
  buildPhoneContinuitySummaryMessages,
} from "../src/phone-continuity.js";

test("phone continuity summaries are refreshed after six dialogue turns", () => {
  assert.equal(PHONE_CONTINUITY_SUMMARY_BATCH_SIZE, 12);
});

test("phone continuity context is omitted when no summary exists", () => {
  assert.equal(buildPhoneContinuityContext("  "), "");
});

test("phone continuity context preserves prior summary and gives recent turns priority", () => {
  const context = buildPhoneContinuityContext("Макс и София обсуждали поездку. София обещала уточнить дату.");
  assert.match(context, /обсуждали поездку/);
  assert.match(context, /обещала уточнить дату/);
  assert.match(context, /При расхождении приоритет имеют прямые реплики/);
  assert.match(context, /Не повторяй вопросы/);
});

test("summary prompt merges prior memory with ordered dialogue and preserves speaker roles", () => {
  const messages = buildPhoneContinuitySummaryMessages({
    previousSummary: "Ранее договорились созвониться вечером.",
    characterName: "София",
    transcript: [
      { speaker_type: "user", content: "Давай обсудим поездку." },
      { speaker_type: "character", content: "Хорошо, я посмотрю даты." },
    ],
  });
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /Не превращай одно в другое/);
  assert.match(messages[1].content, /Ранее договорились созвониться вечером/);
  assert.match(messages[1].content, /Макс/);
  assert.match(messages[1].content, /София/);
  assert.ok(messages[1].content.indexOf("Давай обсудим поездку") < messages[1].content.indexOf("я посмотрю даты"));
});

test("summary prompt ignores empty messages and bounds individual message size", () => {
  const messages = buildPhoneContinuitySummaryMessages({
    transcript: [
      { speaker_type: "user", content: "" },
      { speaker_type: "character", content: "x".repeat(2000) },
    ],
  });
  const payload = JSON.parse(messages[1].content.split("НОВЫЕ РЕПЛИКИ ПО ПОРЯДКУ:\n")[1].split("\n\nВерни")[0]);
  assert.equal(payload.length, 1);
  assert.equal(payload[0].speaker, "Персонаж");
  assert.equal(payload[0].text.length, 1800);
});
