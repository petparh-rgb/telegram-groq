import test from "node:test";
import assert from "node:assert/strict";
import { hasCorruptedUnicode } from "../src/story-output-guard.js";

test("rejects accidental CJK characters in Russian story output", () => {
  assert.equal(hasCorruptedUnicode("лежит в моем обнаженном腕е"), true);
});

test("rejects words with mixed Cyrillic and Latin letters", () => {
  assert.equal(hasCorruptedUnicode('остановимся в отеле "Мелodia"'), true);
});

test("does not reject ordinary Russian text or standalone foreign names", () => {
  assert.equal(hasCorruptedUnicode("Давай остановимся в отеле «Мелодия»."), false);
  assert.equal(hasCorruptedUnicode("Отель Melody расположен рядом."), false);
  assert.equal(hasCorruptedUnicode("Макс, спроси у Артёма."), false);
});

test("handles empty and non-string values safely", () => {
  assert.equal(hasCorruptedUnicode(""), false);
  assert.equal(hasCorruptedUnicode(null), false);
});


test("allows off-scene character mentions but rejects their physical entrance", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const scene = "София и Макс находятся вдвоём в кафе. Артёма в этой сцене нет.";
  const characters = [{ name: "София" }, { name: "Артём" }];
  assert.equal(
    getStoryOutputViolation("София говорит Максу об Артёме. Они иногда видятся.", { scene, characters }),
    null
  );
  assert.deepEqual(
    getStoryOutputViolation("В кафе вошёл Артём и сел рядом с ними.", { scene, characters }),
    { type: "absent_character_presence", names: ["Артём"] }
  );
  assert.deepEqual(
    getStoryOutputViolation("Артём: Привет, ребята.", { scene, characters }),
    { type: "absent_character_presence", names: ["Артём"] }
  );
});

test("rejects unexpected English fragments in Russian story output", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  assert.deepEqual(
    getStoryOutputViolation("Она чувствует его tighter.", { referenceText: "София и Макс в кафе" }),
    { type: "unexpected_latin", words: ["tighter"] }
  );
});

test("rejects actions invented for the player", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  assert.deepEqual(
    getStoryOutputViolation("София улыбнулась, когда Макс обнял её.", {
      playerName: "Макс",
      scene: "София и Макс находятся вдвоём в кафе."
    }),
    { type: "player_agency" }
  );
});


test("rejects invented player actions, thoughts, dialogue, and relationship labels", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const scene = "София, Артём и Макс находятся в отеле.";
  for (const answer of [
    "Макс улыбнулся, наблюдая за ними.",
    "Макс понимал, что София любит Артёма.",
    "Макс: Отлично, друзья!",
    "Его роль кукольного любовника была только временной."
  ]) {
    assert.deepEqual(
      getStoryOutputViolation(answer, { scene, playerName: "Макс" }),
      { type: "player_agency" },
      answer
    );
  }
});

test("allows a player action explicitly supplied in the latest user message", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const instruction = "Макс поднял стакан и предложил тост.";
  assert.equal(
    getStoryOutputViolation("Макс поднял стакан и улыбнулся.", {
      scene: "София и Макс в отеле.",
      playerName: "Макс",
      userInstruction: instruction
    }),
    null
  );
});

test("does not mistake actions of another named character for player actions", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  assert.equal(
    getStoryOutputViolation("Артём обнял Софию и тихо ответил ей.", {
      scene: "София, Артём и Макс находятся в отеле.",
      playerName: "Макс"
    }),
    null
  );
});
