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


test("rejects mentions of a character explicitly absent from the scene", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const scene = "София и Макс находятся вдвоём в кафе. Артёма в этой сцене нет.";
  const characters = [{ name: "София" }, { name: "Артём" }];
  assert.deepEqual(
    getStoryOutputViolation("София говорит Максу об Артёме.", { scene, characters }),
    { type: "absent_character", names: ["Артём"] }
  );
  assert.equal(
    getStoryOutputViolation("София улыбается Максу.", { scene, characters }),
    null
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
    getStoryOutputViolation("София улыбнулась, как он обнимает её.", {
      playerName: "Макс",
      scene: "София и Макс находятся вдвоём в кафе."
    }),
    { type: "player_agency" }
  );
});
