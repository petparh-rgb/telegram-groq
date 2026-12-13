import test from "node:test";
import assert from "node:assert/strict";
import { selectStoryResponders } from "../src/story-turn.js";
import { createArchivedFactContextLoader } from "../src/archived-fact-context.js";

test("direct address takes priority over a full planner selection", () => {
  const cast = ["Анна", "Влад", "Илья", "София"].map((name, i) => ({ id: String(i+1), name }));
  const result = selectStoryResponders("ОТВЕЧАЮТ: 1 2 3", cast, "София, как дела?", 3);
  assert.equal(result[0].id, "4");
  assert.equal(result.length, 3);
});

test("source-free archive rows are never returned", async () => {
  const load = createArchivedFactContextLoader({
    db: async (table) => {
      assert.equal(table, "story_fact_archive");
      return [{ id: "1", fact: "private", known_by: ["c"], source_message_ids: [] }];
    },
    rankRelevantArchivedFacts: rows => rows,
    formatStoryTranscript: () => ""
  });
  assert.deepEqual(await load("s", "c"), { context: "", directEvidence: "" });
});

test("archive search reaches facts beyond the first thousand rows", async () => {
  const offsets = [];
  const target = { id: "old", story_id: "s", fact: "old event", known_by: ["c"], source_message_ids: ["m"] };
  const load = createArchivedFactContextLoader({
    db: async (table, query) => {
      if (table === "story_fact_archive") {
        const offset = Number(query.offset);
        offsets.push(offset);
        return offset < 1000 ? Array.from({length: 500}, (_, i) => ({id: String(offset+i)})) : [target];
      }
      if (table === "messages") return [{id:"m", content:"Сохранила запись.", role:"assistant", delivered_at:"2026-01-05T12:00:00Z", character_id:"c", story_id:"s"}];
      if (table === "stories") return [{id:"s", title:"Old"}];
      if (table === "characters") return [{id:"c", name:"Character"}];
      throw new Error(table);
    },
    rankRelevantArchivedFacts: rows => rows.filter(row => row.id === "old"),
    formatStoryTranscript: () => "evidence"
  });
  const result = await load("s", "c", "old event");
  assert.deepEqual(offsets, [0,500,1000]);
  assert.match(result.context, /old event/);
  assert.equal(result.directEvidence, "evidence");
});
