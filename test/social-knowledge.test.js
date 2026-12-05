import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPerCharacterKnowledgeContext,
  filterCharacterVisibleWorldEvents,
  canCharactersShareKnowledge,
  normalizeKnowledgeTransfers,
} from "../src/social-knowledge.js";

const dima = { id: "dima", name: "Дмитрий", age: 30, gender: "male" };
const artem = { id: "artem", name: "Артём", age: 31, gender: "male" };
const sofia = { id: "sofia", name: "София", age: 28, gender: "female" };
const alina = { id: "alina", name: "Алина", age: 27, gender: "female" };
const anna = { id: "anna", name: "Анна", age: 26, gender: "female" };
const vlad = { id: "vlad", name: "Влад", age: 32, gender: "male" };

test("only Dmitry and Artem share the established close-friend knowledge circle", () => {
  assert.equal(canCharactersShareKnowledge(dima, artem), true);
  assert.equal(canCharactersShareKnowledge(artem, dima), true);
  assert.equal(canCharactersShareKnowledge(dima, vlad), false);
  assert.equal(canCharactersShareKnowledge(vlad, artem), false);
});

test("female characters share within their friendship circle, not with unrelated men", () => {
  assert.equal(canCharactersShareKnowledge(sofia, alina), true);
  assert.equal(canCharactersShareKnowledge(alina, anna), true);
  assert.equal(canCharactersShareKnowledge(sofia, vlad), false);
  assert.equal(canCharactersShareKnowledge(vlad, anna), false);
});

test("each character receives only their own known event block", () => {
  const events = [
    { event_key: "secret-a", description: "Дима рассказал Артёму о встрече.", known_by: ["dima", "artem"] },
    { event_key: "secret-b", description: "София встретилась с Алиной.", known_by: ["sofia", "alina"] },
  ];
  const blocks = buildPerCharacterKnowledgeContext(events, [dima, artem, sofia, alina, vlad]);
  assert.deepEqual(blocks.dima.map((event) => event.source_event_key), ["secret-a"]);
  assert.deepEqual(blocks.artem.map((event) => event.source_event_key), ["secret-a"]);
  assert.deepEqual(blocks.sofia.map((event) => event.source_event_key), ["secret-b"]);
  assert.deepEqual(blocks.alina.map((event) => event.source_event_key), ["secret-b"]);
  assert.deepEqual(blocks.vlad, []);
});

test("a transfer is accepted only when sender knows its persisted source and recipient is in the same circle", () => {
  const sourceEvents = [{
    event_key: "old-secret",
    description: "Дмитрий тайно встретился с человеком.",
    known_by: ["dima"],
    importance: 4,
  }];
  const accepted = normalizeKnowledgeTransfers([{
    source_event_key: "old-secret",
    sender_character_id: "dima",
    recipient_character_id: "artem",
    message_text: "Рассказываю тебе о своей тайной встрече.",
    hours_ago: 1,
  }], [dima, artem, sofia], sourceEvents, 5);
  assert.equal(accepted.length, 1);
  assert.equal(accepted[0].sender_name, "Дмитрий");
  assert.equal(accepted[0].recipient_name, "Артём");
  assert.equal(accepted[0].importance, 4);
  assert.equal(accepted[0].message_text, sourceEvents[0].description, "the persisted disclosure must use only the verified source fact");
});

test("a character cannot disclose an event they do not know or to an outsider", () => {
  const sourceEvents = [{
    event_key: "sofia-secret",
    description: "София поделилась личным событием.",
    known_by: ["sofia"],
  }];
  const transfers = [
    { source_event_key: "sofia-secret", sender_character_id: "vlad", recipient_character_id: "artem", message_text: "Секрет." },
    { source_event_key: "sofia-secret", sender_character_id: "sofia", recipient_character_id: "vlad", message_text: "Секрет." },
  ];
  assert.deepEqual(normalizeKnowledgeTransfers(transfers, [sofia, vlad, artem], sourceEvents, 4), []);
});

test("a recipient who already knows the source and a same-turn chained transfer are rejected", () => {
  const sourceEvents = [{
    event_key: "first-secret",
    description: "София знает секрет.",
    known_by: ["sofia", "alina"],
  }];
  const transfers = [
    { source_event_key: "first-secret", sender_character_id: "sofia", recipient_character_id: "alina", message_text: "Повторяю известное." },
    // This key is a proposed transfer from the same model response, not a persisted source event.
    { source_event_key: "new-transfer-from-alina", sender_character_id: "alina", recipient_character_id: "anna", message_text: "Передаю дальше." },
  ];
  assert.deepEqual(normalizeKnowledgeTransfers(transfers, [sofia, alina, anna], sourceEvents, 4), []);
});

test("a transfer cannot be inferred from a missing or unknown source key", () => {
  const accepted = normalizeKnowledgeTransfers([{
    source_event_key: "invented",
    sender_character_id: "dima",
    recipient_character_id: "artem",
    message_text: "Я тебе расскажу.",
  }], [dima, artem], [], 4);
  assert.deepEqual(accepted, []);
});


test("legacy story facts cannot grant knowledge beyond their direct participants", () => {
  const events = [{
    event_key: "legacy-fact",
    event_type: "story_fact",
    description: "София пережила событие.",
    participant_ids: ["sofia"],
    known_by: ["sofia", "artem"],
  }];
  const blocks = buildPerCharacterKnowledgeContext(events, [sofia, artem]);
  assert.deepEqual(blocks.sofia.map((event) => event.source_event_key), ["legacy-fact"]);
  assert.deepEqual(blocks.artem, []);

  const transfer = normalizeKnowledgeTransfers([{
    source_event_key: "legacy-fact",
    sender_character_id: "artem",
    recipient_character_id: "dima",
    message_text: "Рассказываю.",
  }], [sofia, artem, dima], events, 3);
  assert.deepEqual(transfer, []);
});


test("world event visibility allows verified disclosures but not widened source story facts", () => {
  const events = [
    {
      event_key: "source-fact",
      event_type: "story_fact",
      participant_ids: ["sofia"],
      known_by: ["sofia", "anna"],
      description: "Исходный факт.",
    },
    {
      event_key: "disclosure",
      event_type: "knowledge_transfer",
      participant_ids: ["sofia", "anna"],
      known_by: ["sofia", "anna"],
      description: "София рассказала Анне.",
    },
  ];

  assert.deepEqual(
    filterCharacterVisibleWorldEvents(events, "anna").map((event) => event.event_key),
    ["disclosure"]
  );
});
