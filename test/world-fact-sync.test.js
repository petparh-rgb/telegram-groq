import test from "node:test";
import assert from "node:assert/strict";
import { buildStoryFactWorldEventRows } from "../src/world-fact-sync.js";

test("archived facts become deterministic world events with original knowledge boundaries", () => {
  const facts = [{
    fact_key: "sofia-met-anna",
    fact: "София встретилась с Анной в клинике.",
    occurred_at: "2026-12-03T12:00:00.000Z",
    participant_ids: ["sofia", "anna"],
    known_by: ["sofia", "anna"],
    importance: 4,
  }];

  const first = buildStoryFactWorldEventRows(facts, { worldId: "world-1", storyId: "story-1" });
  const second = buildStoryFactWorldEventRows(facts, { worldId: "world-1", storyId: "story-1" });

  assert.equal(first.length, 1);
  assert.deepEqual(first, second);
  assert.equal(first[0].event_type, "story_fact");
  assert.equal(first[0].description, facts[0].fact);
  assert.deepEqual(first[0].known_by, ["sofia", "anna"]);
  assert.deepEqual(first[0].participant_ids, ["sofia", "anna"]);
  assert.equal(first[0].source_story_id, "story-1");
  assert.equal(first[0].world_id, "world-1");
});

test("facts with no known characters remain private to no character", () => {
  const rows = buildStoryFactWorldEventRows([{
    fact_key: "private-fact",
    fact: "Личный факт.",
    occurred_at: "2026-12-03T12:00:00.000Z",
    participant_ids: [],
    known_by: [],
    importance: 2,
  }], { worldId: "world-1", storyId: "story-1" });

  assert.deepEqual(rows[0].known_by, []);
  assert.deepEqual(rows[0].participant_ids, []);
});

test("invalid or incomplete archived facts are not promoted to world canon", () => {
  const rows = buildStoryFactWorldEventRows([
    { fact_key: "missing-time", fact: "Нет времени" },
    { fact_key: "", fact: "Нет ключа", occurred_at: "2026-12-03T12:00:00.000Z" },
    { fact_key: "missing-fact", fact: " ", occurred_at: "2026-12-03T12:00:00.000Z" },
  ], { worldId: "world-1", storyId: "story-1" });

  assert.deepEqual(rows, []);
});


test("a legacy widened known_by list is reduced to direct story participants", () => {
  const rows = buildStoryFactWorldEventRows([{
    fact_key: "legacy-shared-fact",
    fact: "Факт из старого архива.",
    occurred_at: "2026-12-04T05:21:54.264Z",
    participant_ids: ["sofia"],
    known_by: ["sofia", "artem"],
    importance: 3,
  }], { worldId: "world-1", storyId: "story-1" });

  assert.deepEqual(rows[0].participant_ids, ["sofia"]);
  assert.deepEqual(rows[0].known_by, ["sofia"]);
});
