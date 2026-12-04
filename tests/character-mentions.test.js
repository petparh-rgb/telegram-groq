import test from "node:test";
import assert from "node:assert/strict";
import { resolveCharacterMentions, formatCharacterMentionContext } from "../src/character-mentions.js";

const characters = [
  { id: "id-artem", name: "Артём" },
  { id: "id-sofia", name: "София" },
  { id: "id-darya", name: "Дарья" },
];

test("resolves Russian case forms to stable character IDs", () => {
  const result = resolveCharacterMentions("Поговори с Артёмом, потом позови Софию и Дарью.", characters);
  assert.deepEqual(result.mentions.map((item) => item.id).sort(), ["id-artem", "id-darya", "id-sofia"]);
});

test("normalizes ё and matches the canonical ID", () => {
  const result = resolveCharacterMentions("Артема нужно пригласить", characters);
  assert.equal(result.mentions[0]?.id, "id-artem");
});

test("does not match a character name inside a longer unrelated word", () => {
  const result = resolveCharacterMentions("Артемовский район далеко", characters);
  assert.equal(result.mentions.length, 0);
});

test("reports ambiguous aliases instead of guessing", () => {
  const result = resolveCharacterMentions("Саша, подойди", [
    { id: "one", name: "Саша" },
    { id: "two", name: "Александр Саша" },
  ]);
  assert.ok(result.ambiguous.some((item) => item.matchedText === "саша"));
});

test("mention context separates identity from presence and knowledge", () => {
  const context = formatCharacterMentionContext({
    mentions: [{ id: "id-artem", name: "Артём", matchedText: "Артёмом" }],
  });
  assert.match(context, /ID: id-artem/);
  assert.match(context, /НЕ добавляет персонажа в сцену/);
});
