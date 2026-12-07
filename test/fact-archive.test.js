import test from "node:test";
import assert from "node:assert/strict";
import {
  FACT_ARCHIVE_BATCH_SIZE,
  normalizeArchivedFacts,
  parseFactArchiveResponse,
  rankRelevantArchivedFacts,
  selectFactArchiveBatch,
  buildFactArchiveCursorFilter,
} from "../src/fact-archive.js";

const messages = [
  { id: "m1", role: "user", content: "София обещает приехать в субботу.", created_at: "2026-12-01T10:00:00Z" },
  { id: "m2", role: "assistant", character_id: "sofia", content: "Я обещаю приехать в субботу.", created_at: "2026-12-01T10:00:01Z" },
];

test("fact archive uses small batches instead of one extraction per reply", () => {
  assert.equal(FACT_ARCHIVE_BATCH_SIZE, 20);
});

test("fact archive waits for a full batch during normal turns but flushes the final tail", () => {
  const pending = Array.from({ length: 7 }, (_, index) => ({ id: String(index + 1) }));
  assert.deepEqual(selectFactArchiveBatch(pending, FACT_ARCHIVE_BATCH_SIZE, false), []);
  assert.deepEqual(selectFactArchiveBatch(pending, FACT_ARCHIVE_BATCH_SIZE, true), pending);
});

test("fact archive flush remains bounded to one batch per extraction", () => {
  const pending = Array.from({ length: 45 }, (_, index) => ({ id: String(index + 1) }));
  assert.equal(selectFactArchiveBatch(pending, FACT_ARCHIVE_BATCH_SIZE, true).length, 20);
});

test("parses a JSON fact extraction response, including fenced JSON", () => {
  assert.deepEqual(parseFactArchiveResponse('```json\n{"facts":[{"fact":"Обещание"}]}\n```'), [{ fact: "Обещание" }]);
  assert.equal(parseFactArchiveResponse("not json"), null);
});

test("keeps only facts linked to actual source message IDs", () => {
  const facts = normalizeArchivedFacts([
    { fact: "София пообещала приехать в субботу.", source_message_ids: ["m1", "m2", "fake"], participant_ids: ["sofia"], known_by: ["sofia"], importance: 5 },
    { fact: "Выдуманный факт без источника.", source_message_ids: ["fake"], known_by: ["sofia"] },
  ], messages, ["sofia", "anna"]);
  assert.equal(facts.length, 1);
  assert.deepEqual(facts[0].source_message_ids, ["m1", "m2"]);
  assert.ok(facts[0].known_by.includes("sofia"));
  assert.equal(facts[0].importance, 5);
});

test("the author of a source message is included in their own knowledge boundary", () => {
  const facts = normalizeArchivedFacts([
    { fact: "София сказала, что устала после работы.", source_message_ids: ["m2"], known_by: [], participant_ids: [] },
  ], messages, ["sofia", "anna"]);
  assert.deepEqual(facts[0].known_by, ["sofia"]);
});

test("does not grant knowledge to a nonparticipant based only on the model's known_by claim", () => {
  const facts = normalizeArchivedFacts([
    { fact: "София рассказала Анне о встрече в кафе.", source_message_ids: ["m2"], participant_ids: ["sofia"], known_by: ["sofia", "anna"] },
  ], messages, ["sofia", "anna"]);
  assert.deepEqual(facts[0].known_by, ["sofia"]);
});

test("model cannot add a silent story-roster character as a participant or witness", () => {
  const facts = normalizeArchivedFacts([
    {
      fact: "София рассказала Анне о встрече в кафе.",
      source_message_ids: ["m2"],
      participant_ids: ["sofia", "anna"],
      known_by: ["sofia", "anna"],
    },
  ], messages, ["sofia", "anna"]);
  assert.equal(facts.length, 1);
  assert.deepEqual(facts[0].participant_ids, ["sofia"]);
  assert.deepEqual(facts[0].known_by, ["sofia"]);
});

test("a starred user-authored event is archived only for characters whose replies acknowledge it", () => {
  const authorialMessages = [
    { id: "event", role: "user", content: "[АВТОРСКОЕ СОБЫТИЕ — УЖЕ ПРОИЗОШЛО]: Артём пукает в компот.", created_at: "2026-12-01T10:00:00Z" },
    { id: "sofia-reply", role: "assistant", character_id: "sofia", content: "София отодвинула стакан и посмотрела на Артёма.", created_at: "2026-12-01T10:00:01Z" },
  ];
  const facts = normalizeArchivedFacts([{
    fact: "Артём пукнул в компот, и София это заметила.",
    source_message_ids: ["event", "sofia-reply"],
    participant_ids: ["artem", "sofia", "anna"],
    known_by: ["artem", "sofia", "anna"],
  }], authorialMessages, ["artem", "sofia", "anna"]);
  assert.equal(facts.length, 1);
  assert.deepEqual(facts[0].participant_ids, ["sofia"]);
  assert.deepEqual(facts[0].known_by, ["sofia"]);
});

test("facts sourced only from a user message are not assigned to an AI character without acknowledgment", () => {
  const facts = normalizeArchivedFacts([
    {
      fact: "Макс сообщил, что встреча состоится в субботу.",
      source_message_ids: ["m1"],
      participant_ids: ["sofia", "anna"],
      known_by: ["sofia", "anna"],
    },
  ], messages, ["sofia", "anna"]);
  assert.deepEqual(facts, []);
});

test("does not grant knowledge to characters outside the story roster", () => {
  const facts = normalizeArchivedFacts([
    { fact: "София пообещала приехать в субботу.", source_message_ids: ["m2"], known_by: ["sofia", "intruder"] },
  ], messages, ["sofia", "anna"]);
  assert.deepEqual(facts[0].known_by, ["sofia"]);
});

test("relevant fact retrieval respects character-specific known_by boundaries", () => {
  const facts = [
    { fact: "София обещала приехать в субботу.", known_by: ["sofia"], importance: 5 },
    { fact: "Анна встречалась с Дмитрием в кафе.", known_by: ["anna"], importance: 5 },
  ];
  const selected = rankRelevantArchivedFacts(facts, "sofia", "Напомни про субботу", 5);
  assert.equal(selected.length, 1);
  assert.match(selected[0].fact, /София обещала/);
});

test("ranks matching older facts ahead of unrelated recent facts", () => {
  const facts = [
    { fact: "София купила кофе.", known_by: ["sofia"], importance: 5 },
    { fact: "Макс и София договорились о поездке в субботу.", known_by: ["sofia"], importance: 2 },
  ];
  const selected = rankRelevantArchivedFacts(facts, "sofia", "Что мы решили насчёт поездки в субботу?", 5);
  assert.match(selected[0].fact, /договорились о поездке/);
});



test("does not inject unrelated archive facts into a story turn", () => {
  const facts = [
    { fact: "София купила кофе в кафе.", known_by: ["sofia"], importance: 5 },
    { fact: "София обещала приехать в субботу.", known_by: ["sofia"], importance: 4 },
  ];
  assert.deepEqual(rankRelevantArchivedFacts(facts, "sofia", "Как погода сегодня?", 4), []);
});

test("cross-story recall can retrieve more than the previous four strongest facts", () => {
  const facts = Array.from({ length: 12 }, (_, index) => ({
    fact: `София и Макс обсуждали важную поездку номер ${index + 1}.`,
    known_by: ["sofia"],
    importance: index === 0 ? 5 : 3,
    occurred_at: `2026-11-${String(index + 1).padStart(2, "0")}T10:00:00Z`,
  }));
  const selected = rankRelevantArchivedFacts(facts, "sofia", "Что мы обсуждали про поездку?", 10);
  assert.equal(selected.length, 10);
  assert.ok(selected.some((item) => item.fact.includes("номер 10")));
});

test("cross-story recall still excludes private facts Sofia does not know", () => {
  const facts = [
    { fact: "София обсуждала поездку с Максом.", known_by: ["sofia"], importance: 4 },
    { fact: "Анна тайно встречалась с Дмитрием.", known_by: ["anna"], importance: 5 },
  ];
  const selected = rankRelevantArchivedFacts(facts, "sofia", "Что происходило с Дмитрием?", 10);
  assert.equal(selected.length, 0);
});


test("fact archive cursor advances past messages sharing the same timestamp", () => {
  assert.deepEqual(
    buildFactArchiveCursorFilter({
      last_processed_created_at: "2026-12-04T02:00:00.000Z",
      last_processed_message_id: "00000000-0000-0000-0000-000000000020",
    }),
    {
      or: "(created_at.gt.2026-12-04T02:00:00.000Z,and(created_at.eq.2026-12-04T02:00:00.000Z,id.gt.00000000-0000-0000-0000-000000000020))",
    }
  );
  assert.deepEqual(buildFactArchiveCursorFilter(null), {});
});


test("archive retrieval matches Russian inflected forms of the same event", () => {
  const facts = [{
    fact: "София и Макс договорились о поездке в субботу.",
    known_by: ["sofia"],
    importance: 2,
    occurred_at: "2026-11-01T10:00:00Z",
  }];
  const selected = rankRelevantArchivedFacts(facts, "sofia", "Что мы решили насчёт поездки?", 5);
  assert.equal(selected.length, 1);
  assert.match(selected[0].fact, /договорились о поездке/);
});

test("does not archive facts that assign invented names to registered people", () => {
  const facts = normalizeArchivedFacts([
    {
      fact: "Алексей (Макс) и Дерекс (Дмитрий) пришли на встречу.",
      source_message_ids: ["m1", "m2"],
      importance: 4,
    },
  ], messages, ["sofia", "dmitry"], [
    { id: "sofia", name: "София" },
    { id: "dmitry", name: "Дмитрий" },
  ]);
  assert.deepEqual(facts, []);
});

test("late arrivals cannot acquire earlier facts through mixed-source extraction",()=>{
  const roster=["sofia","anna"];
  const messages=[
    {id:"101",role:"assistant",character_id:"sofia",content:"София обсуждала поездку.",created_at:"2026-12-01T10:00:00Z"},
    {id:"105",role:"user",content:"Новый участник Анна",created_at:"2026-12-01T10:05:00Z"},
    {id:"106",role:"assistant",character_id:"anna",content:"Анна поздоровалась.",created_at:"2026-12-01T10:05:01Z"},
    {id:"107",role:"assistant",character_id:"anna",content:"Анна сказала, что приехала на автобусе.",created_at:"2026-12-01T10:05:02Z"}
  ];
  const joins=new Map([["anna","105"]]);
  const facts=normalizeArchivedFacts([
    {fact:"София обсуждала поездку.",source_message_ids:["101","106"],known_by:roster},
    {fact:"Анна приехала на автобусе.",source_message_ids:["107"],known_by:roster}
  ],messages,roster,[],joins);
  assert.deepEqual(facts.map(f=>f.known_by),[["sofia"],["anna"]]);
});
test("join boundaries compare message IDs as exact big integers",()=>{
  const facts=normalizeArchivedFacts([{fact:"Анна обсуждала встречу.",source_message_ids:["9007199254740992"]}],[
    {id:"9007199254740992",role:"assistant",character_id:"anna",created_at:"2026-12-01T10:00:00Z"}
  ],["anna"],[],new Map([["anna","9007199254740993"]]));
  assert.deepEqual(facts,[]);
});

test("a lesson with Max is indexed from Sofia's exact saved words and belongs to her", () => {
  const fact = "Я поняла, что мне важнее всего доверие.";
  const original = [
    { id: "1", role: "user", content: "После завершения мы поговорили." },
    { id: "2", role: "assistant", character_id: "s", content: fact },
    { id: "3", role: "assistant", character_id: "a", content: fact },
  ];
  const roster = [{ id: "s", name: "София" }, { id: "a", name: "Анна" }];
  const lesson = { fact, sofia_lesson: true, source_message_ids: ["2"] };
  const archive = data => normalizeArchivedFacts([data], original, ["s", "a"], roster);
  const [stored] = archive(lesson);
  assert.deepEqual(stored.known_by, ["s"]);
  assert.equal(stored.fact_key, "sofia lesson 2");
  assert.deepEqual(archive({ ...lesson, source_message_ids: ["3"] }), []);
  assert.deepEqual(archive({ ...lesson, fact: "Она решила переехать в другой город." }), []);
});

test("managed archive rejects absent and unknown sources instead of silently trimming them",()=>{
 const ledger=new Map([
  ["a",[{source:"initial",joinedMessageId:null,leftMessageId:"20"},{source:"returned",joinedMessageId:"40",leftMessageId:null}]],
  ["b",[{source:"initial",joinedMessageId:null,leftMessageId:null}]]
 ]);
 const messages=[{id:"10",role:"assistant",character_id:"a"},{id:"30",role:"assistant",character_id:"b"},{id:"41",role:"assistant",character_id:"a"}];
 const fact="Персонаж рассказал о поездке в субботу.";
 const extract=ids=>normalizeArchivedFacts([{fact,source_message_ids:ids}],messages,["a","b"],[],new Map(),ledger);
 assert.deepEqual(extract(["10","30","41"])[0].known_by,["b"]);
 assert.deepEqual(extract(["41","999"]),[]);
 assert.deepEqual(extract([41]),[]);
 assert.deepEqual(extract(["10","41"])[0].known_by,["a"]);
});
