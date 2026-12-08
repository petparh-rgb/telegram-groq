import test from "node:test";
import assert from "node:assert/strict";
import { rankRelevantCharacterMemories } from "../src/character-memory.js";

test("cross-story memory selection matches Russian inflected forms", () => {
  const memories = [
    { memory: "[story_id:1] София и Макс договорились о поездке в субботу.", importance: 3, created_at: "2026-11-01T10:00:00Z" },
    { memory: "[story_id:2] София купила кофе.", importance: 5, created_at: "2026-12-01T10:00:00Z" },
  ];
  const selected = rankRelevantCharacterMemories(memories, "Что мы решили насчёт поездки?", 8);
  assert.equal(selected.length, 2);
  assert.match(selected[0].memory, /договорились о поездке/);
});

test("broad turns retain a small high-quality autobiographical baseline", () => {
  const memories = [
    { memory: "София обещала Максу приехать.", importance: 5 },
    { memory: "София и Анна поссорились.", importance: 3 },
    { memory: "София любит кофе.", importance: 2 },
  ];
  const selected = rankRelevantCharacterMemories(memories, "Расскажи, как дела.", 8);
  assert.equal(selected.length, 3);
  assert.match(selected[0].memory, /обещала/);
});

test("duplicate memories are not repeated in the prompt", () => {
  const selected = rankRelevantCharacterMemories([
    { memory: "София обещала приехать.", importance: 4 },
    { memory: "София обещала приехать.", importance: 3 },
  ], "", 8);
  assert.equal(selected.length, 1);
});

test("large memory selection preserves older relevant facts, baseline limit and stable tie order",()=>{
 const rows=Array.from({length:3000},(_,i)=>({id:String(i),memory:"Запись "+i+" о прогулке",importance:5,created_at:"2026-12-01T10:00:00Z"}));
 rows.push({id:"old",memory:"Договорились о поездке",importance:1,created_at:"2025-01-01T00:00:00Z"});
 const matches=rankRelevantCharacterMemories(rows,"поездка",16);
 assert.equal(matches[0].id,"old");
 assert.deepEqual(matches.slice(1).map(x=>x.id),["0","1","2"]);
 assert.deepEqual(rankRelevantCharacterMemories(rows,"",3).map(x=>x.id),["0","1","2"]);
});
