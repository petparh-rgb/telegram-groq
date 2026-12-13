import test from "node:test";
import assert from "node:assert/strict";
import { rankRelevantCharacterMemories } from "../src/character-memory.js";
test("Russian inflection variants receive recall priority over unrelated memories", () => {
 const rows = [{memory:"Встречались в парке",importance:3},{memory:"Купили хлеб",importance:3}];
 assert.equal(rankRelevantCharacterMemories(rows,"встреча",1)[0].memory,rows[0].memory);
});
test("Exact matches outrank weak prefix matches at equal importance", () => {
 const rows = [{memory:"Встречались в парке",importance:3},{memory:"Встреча дома",importance:3}];
 assert.equal(rankRelevantCharacterMemories(rows,"встреча",1)[0].memory,rows[1].memory);
});
