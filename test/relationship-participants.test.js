import test from "node:test";
import assert from "node:assert/strict";
import { getRelationshipParticipantRoster } from "../src/relationship-participants.js";

test("relationship updates include only unique characters who contributed to the turn", () => {
  const sofia = { id: "sofia", name: "София" };
  const anna = { id: "anna", name: "Анна" };
  const absent = { id: "vlad", name: "Влад" };
  const roster = getRelationshipParticipantRoster([
    { character: sofia, answer: "..." },
    { character: anna, answer: "..." },
    { character: sofia, answer: "Повторная запись не создаёт второго участника." },
    { character: null, answer: "Без персонажа." },
  ]);
  assert.deepEqual(roster, [sofia, anna]);
  assert.equal(roster.some((character) => character.id === absent.id), false);
});

test("returns an empty roster for turns with no character replies", () => {
  assert.deepEqual(getRelationshipParticipantRoster([]), []);
  assert.deepEqual(getRelationshipParticipantRoster(null), []);
});
