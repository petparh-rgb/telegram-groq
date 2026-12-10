import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isPhoneReplyRepetition } from "../src/phone.js";

const original = "Вчера вечером мы встретились возле библиотеки, обсудили расписание занятий и договорились вместе подготовить доклад.";
const turn = content => ({speaker_type:"character",content});

test("detects repeated earlier answer despite intervening character reply", () => {
  assert.equal(isPhoneReplyRepetition(original, [turn(original), turn("Сегодня у меня совсем другие планы.")]), true);
});
test("detects reordered and inflected vocabulary in a near duplicate", () => {
  const paraphrase = "Возле библиотеки вчера вечером мы встретились и договорились вместе подготовить доклад, обсудив расписание занятий.";
  assert.equal(isPhoneReplyRepetition(paraphrase, [turn(original)]), true);
});
test("permits distinct reply on the same topic", () => {
  assert.equal(isPhoneReplyRepetition("Библиотека сегодня закрыта, поэтому предлагаю перенести занятие на пятницу и встретиться в другом месте.", [turn(original)]), false);
});
test("does not mistake user messages for prior character replies", () => {
  assert.equal(isPhoneReplyRepetition(original, [{speaker_type:"user",content:original}]), false);
});
test("does not block an answer that adds substantial new information", () => {
  assert.equal(isPhoneReplyRepetition(original + " Затем выяснилось, что аудитория занята, преподаватель перенес экзамен на следующую неделю, а организаторы отменили конференцию.", [turn(original)]), false);
});
test("final verified response is checked before delivery", () => {
  const source = readFileSync(new URL("../src/phone.js", import.meta.url), "utf8");
  const block = source.slice(source.indexOf("async function generateCharacterReplySafely"),source.indexOf("async function incrementPhoneContinuityPending"));
  assert.match(block, /const finalReply = keepSofiaReplyTender\([^;]+choosePhoneReplyAfterVerification\([^;]+;\s*if \(isPhoneReplyRepetition\(finalReply, transcript\)\)/);
});
