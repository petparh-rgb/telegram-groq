import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createAdminMaintenanceWorker } from "../src/admin-maintenance.js";
test("replay uses a separate cursor and never overwrites existing facts", () => {
  const source = readFileSync(new URL("../src/bot.js", import.meta.url), "utf8");
  const start = source.indexOf("async function archiveStoryFacts(");
  const end = source.indexOf("\nasync function ", start + 10);
  const block = source.slice(start, end);
  assert.match(block, /const stateTable = replay \? "story_fact_archive_replay_state" : "story_fact_archive_state"/);
  assert.match(block, /db\(stateTable,\s*\{/);
  assert.match(block, /db\(stateTable, \{ on_conflict: "story_id" \}, "POST"/);
  assert.match(block, /replay \? "resolution=ignore-duplicates,return=minimal" : "resolution=merge-duplicates,return=minimal"/);
  assert.match(source, /replay: operation === "archive_replay_batch"/);
});
test("worker passes only the explicitly allowed replay operation to the archive handler", async () => {
  const writes = [];
  let call;
  const tick = createAdminMaintenanceWorker({
    isReady: () => true,
    runExclusive: async task => task(),
    db: async (_table, _query, method, body) => {
      if (!method) return [{id:"job",story_id:"story",operation:"archive_replay_batch",status:"queued"}];
      writes.push(body);
      return [{id:"job"}];
    },
    archiveBatch: async (...args) => { call = args; return 3; },
    onError: err => { throw err; },
  });
  await tick();
  assert.deepEqual(call, ["story", "archive_replay_batch"]);
  assert.equal(writes[1].status, "completed");
  assert.deepEqual(writes[1].result, {processed:3});
});
