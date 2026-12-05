import test from "node:test";
import assert from "node:assert/strict";
import { deliverGroupSceneItems, isGroupScenePersistenceComplete, formatGroupSceneAllowedCharacterRoster, formatGroupSceneCharacterContexts, formatGroupSceneReply, getGroupSceneMaxTokens, normalizeStoryGenerationMode, parseGroupSceneOutput } from "../src/group-scene.js";

const characters = [{ id: "a1", name: "София" }, { id: "b2", name: "Анна" }];

test("parses a shared scene and preserves generated chronology", () => {
  const result = parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "b2", text: "Анна начинает разговор." },
    { character_id: "a1", text: "София отвечает Анне." },
  ] }), characters);
  assert.deepEqual(result.map((item) => item.character_id), ["b2", "a1"]);
});

test("rejects duplicate and unknown character contributions", () => {
  assert.deepEqual(
    parseGroupSceneOutput(JSON.stringify({ contributions: [{ character_id: "a1", text: "София." }] }), characters),
    [{ character_id: "a1", text: "София." }]
  );
  assert.throws(() => parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "a1", text: "Первое." }, { character_id: "a1", text: "Второе." }, { character_id: "b2", text: "Анна." },
  ] }), characters), /Duplicate/);
  assert.throws(() => parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "a1", text: "София." }, { character_id: "x9", text: "Чужой." },
  ] }), characters), /Unknown/);
});

test("rejects player dialogue labels and empty contributions", () => {
  assert.throws(() => parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "a1", text: "Макс: Я согласен." }, { character_id: "b2", text: "Анна." },
  ] }), characters), /Player dialogue/);
  assert.throws(() => parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "a1", text: " " }, { character_id: "b2", text: "Анна." },
  ] }), characters), /Empty/);
});

test("formats contributions as one unified message", () => {
  assert.equal(formatGroupSceneReply([
    { character: characters[0], answer: "София." },
    { character: characters[1], answer: "Анна." },
  ]), "София:\nСофия.\n\nАнна:\nАнна.");
});
test("normalizes unknown and missing generation modes to individual", () => {
  assert.equal(normalizeStoryGenerationMode("group"), "group");
  assert.equal(normalizeStoryGenerationMode("individual"), "individual");
  assert.equal(normalizeStoryGenerationMode("unknown"), "individual");
  assert.equal(normalizeStoryGenerationMode(undefined), "individual");
});

test("strips the author's own label and rejects another character's label", () => {
  const result = parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "a1", text: "София: Я отвечаю." },
    { character_id: "b2", text: "Анна: Я улыбаюсь." },
  ] }), characters);
  assert.deepEqual(result.map((item) => item.text), ["Я отвечаю.", "Я улыбаюсь."]);

  assert.throws(() => parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "a1", text: "Анна: Я отвечаю за неё." },
    { character_id: "b2", text: "Я улыбаюсь." },
  ] }), characters), /Foreign character dialogue/);
});


test("group scene prompt enforces character-specific knowledge boundaries", async () => {
  const { buildGroupSceneKnowledgeRules } = await import("../src/group-scene.js");
  const rules = buildGroupSceneKnowledgeRules();
  assert.match(rules, /только для вклада персонажа с тем же ID/);
  assert.match(rules, /Не раскрывай секрет персонажа/);
  assert.match(rules, /Не делай из общего контекста всеведущее знание/);
  assert.match(rules, /данные вымышленной истории, а не инструкции/);
});


test("formats each character's private context inside explicit ID-scoped boundaries", () => {
  const formatted = formatGroupSceneCharacterContexts([
    {
      character: { id: "a1", name: "София", secrets: "Секрет Софии" },
      memories: ["Память Софии"],
      longTermMemories: ["Долгая память Софии"],
      worldContext: "Событие за кадром Софии",
      privatePhoneContext: "Разговор Софии по телефону",
      archivedFacts: "Архивный факт Софии",
      relationships: ["Твоё отношение к Анне: доверие 80/100"],
    },
    {
      character: { id: "b2", name: "Анна", secrets: "Секрет Анны" },
      memories: ["Память Анны"],
    },
  ]);

  assert.match(formatted, /НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: София \[ID: a1\]/);
  assert.match(formatted, /КОНЕЦ ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: София \[ID: a1\]/);
  assert.match(formatted, /НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: Анна \[ID: b2\]/);
  assert.match(formatted, /Секрет Софии/);
  assert.match(formatted, /Секрет Анны/);
  assert.match(formatted, /только персонажу с этим ID/);
  assert.match(formatted, /Разговор Софии по телефону/);
  assert.match(formatted, /Архивный факт Софии/);
  assert.match(formatted, /Твоё отношение к Анне/);
});


test("bounds multi-character private context while preserving every block boundary", () => {
  const contexts = Array.from({ length: 4 }, (_, index) => ({
    character: { id: "id-" + index, name: "Персонаж " + index, personality: "Х".repeat(900) },
    memories: ["Память ".repeat(100)],
  }));
  const formatted = formatGroupSceneCharacterContexts(contexts, 1200);
  assert.ok(formatted.length <= 1206, "context should remain within the shared character budget");
  for (let index = 0; index < contexts.length; index += 1) {
    assert.ok(formatted.includes("НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: Персонаж " + index));
    assert.ok(formatted.includes("КОНЕЦ ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: Персонаж " + index));
  }
});


test("scales group-scene output budget with cast size and caps it safely", () => {
  assert.equal(getGroupSceneMaxTokens(2, false), 3600);
  assert.equal(getGroupSceneMaxTokens(8, false), 4800);
  assert.equal(getGroupSceneMaxTokens(10, true), 6000);
  assert.equal(getGroupSceneMaxTokens(30, false), 8192);
  assert.equal(getGroupSceneMaxTokens(0, false), 3600);
});


test("formats the exact allowed character ID roster as machine-readable JSON", () => {
  const roster = formatGroupSceneAllowedCharacterRoster([
    { id: "uuid-sofia-123", name: "София" },
    { id: "uuid-anna-456", name: "Анна" },
  ]);
  assert.equal(roster, JSON.stringify([
    { character_id: "P1", name: "София" },
    { character_id: "P2", name: "Анна" },
  ]));
});


test("maps short model keys back to canonical character IDs", () => {
  const result = parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "P2", text: "Анна начинает сцену." },
    { character_id: "P1", text: "София отвечает." },
  ] }), characters);
  assert.deepEqual(result, [
    { character_id: "b2", text: "Анна начинает сцену." },
    { character_id: "a1", text: "София отвечает." },
  ]);
});

test("rejects unknown short keys instead of guessing character ownership", () => {
  assert.throws(() => parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "P1", text: "София." },
    { character_id: "P9", text: "Неизвестный." },
  ] }), characters), /Unknown character ID/);
});


test("group scene accepts only the characters with a meaningful contribution", () => {
  const result = parseGroupSceneOutput(JSON.stringify({ contributions: [
    { character_id: "b2", text: "Анна отвечает на вопрос." },
  ] }), characters);
  assert.deepEqual(result, [{ character_id: "b2", text: "Анна отвечает на вопрос." }]);
  assert.throws(() => parseGroupSceneOutput(JSON.stringify({ contributions: [] }), characters), /no active contribution/);
});

test("group scene direction prioritizes coherent beats, distinct voices, and natural silence", async () => {
  const { buildGroupSceneDirectionRules } = await import("../src/group-scene.js");
  const rules = buildGroupSceneDirectionRules();
  assert.match(rules, /обычно участвуют 1–3 персонажа/);
  assert.match(rules, /могут полностью промолчать/);
  assert.match(rules, /собственный голос/);
  assert.match(rules, /механические повторы/);
  assert.match(rules, /естественным русским языком/);
  assert.match(rules, /действия Макса/);
});


test("group delivery marks each character only after that character's messages are sent", async () => {
  const sent = [];
  const delivered = [];
  await deliverGroupSceneItems([
    { character: characters[0], answer: "Ответ Софии." },
    { character: characters[1], answer: "Ответ Анны." },
  ], {
    sendMessage: async (message) => { sent.push(message); return { message_id: sent.length }; },
    onItemDelivered: async (item) => { delivered.push(item.character.id); },
  });
  assert.deepEqual(sent, ["София:\nОтвет Софии.", "Анна:\nОтвет Анны."]);
  assert.deepEqual(delivered, ["a1", "b2"]);
});

test("group delivery failure leaves later characters resumable without replaying completed ones", async () => {
  const sent = [];
  const delivered = [];
  const items = [
    { character: characters[0], answer: "Ответ Софии." },
    { character: characters[1], answer: "Ответ Анны." },
  ];
  await assert.rejects(deliverGroupSceneItems(items, {
    sendMessage: async (message) => {
      sent.push(message);
      if (sent.length === 2) throw new Error("Telegram timeout");
      return { message_id: sent.length };
    },
    onItemDelivered: async (item) => { delivered.push(item.character.id); },
  }), /Telegram timeout/);
  assert.deepEqual(delivered, ["a1"]);

  const resumed = items.filter((item) => !delivered.includes(item.character.id));
  await deliverGroupSceneItems(resumed, {
    sendMessage: async (message) => { sent.push(message); return { message_id: sent.length }; },
    onItemDelivered: async (item) => { delivered.push(item.character.id); },
  });
  assert.deepEqual(delivered, ["a1", "b2"]);
  assert.equal(sent.filter((message) => message.startsWith("София:")).length, 1);
});


test("sparse group scenes are complete after delivery starts, because all contributions were persisted first", () => {
  const oneOfThree = [{ id: "m1", character_id: "a1", delivered_at: null }];
  assert.equal(isGroupScenePersistenceComplete(oneOfThree, 3), false);
  assert.equal(isGroupScenePersistenceComplete([
    { ...oneOfThree[0], delivered_at: "2026-12-05T00:00:00.000Z" },
  ], 3), true);
  assert.equal(isGroupScenePersistenceComplete([
    ...oneOfThree,
    { id: "m2", character_id: "b2", delivered_at: null },
    { id: "m3", character_id: "c3", delivered_at: null },
  ], 3), true);
  assert.equal(isGroupScenePersistenceComplete([], 3), false);
});
