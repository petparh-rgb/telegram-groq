import test from "node:test";
import assert from "node:assert/strict";
import { createAdminMaintenanceWorker } from "../src/admin-maintenance.js";

function fixture({ ready = true, operation = "archive_batch", claim = true, archive = async () => 12 } = {}) {
  const writes = [];
  let reads = 0;
  let calls = 0;
  const tick = createAdminMaintenanceWorker({
    isReady: () => ready,
    db: async (table, query, method, body) => {
      assert.equal(table, "bot_admin_jobs");
      if (!method) { reads++; return [{ id: "job", operation, story_id: "story" }]; }
      writes.push({ query, body });
      return query.status === "eq.queued" && !claim ? [] : [{ id: "job" }];
    },
    archiveBatch: async (id) => { calls++; assert.equal(id, "story"); return archive(); },
  });
  return { tick, writes, stats: () => ({ reads, calls }) };
}

test("maintenance only runs when ready", async () => {
  const f = fixture({ ready: false });
  await f.tick();
  assert.deepEqual(f.stats(), { reads: 0, calls: 0 });
});

test("one job is claimed and completed with confirmed count", async () => {
  const f = fixture();
  await Promise.all([f.tick(), f.tick()]);
  assert.deepEqual(f.stats(), { reads: 1, calls: 1 });
  assert.equal(f.writes[0].query.status, "eq.queued");
  assert.equal(f.writes[1].query.status, "eq.running");
  assert.deepEqual(f.writes[1].body.result, { processed: 12 });
  assert.equal(f.writes[1].body.status, "completed");
});

test("failed claim never performs work", async () => {
  const f = fixture({ claim: false });
  await f.tick();
  assert.equal(f.stats().calls, 0);
  assert.equal(f.writes.length, 1);
});

test("unsupported operation never runs", async () => {
  const f = fixture({ operation: "unknown" });
  await f.tick();
  assert.equal(f.stats().calls, 0);
  assert.equal(f.writes[1].body.status, "failed");
});

test("failed operation records generic error, no private text", async () => {
  const f = fixture({ archive: async () => { throw new Error("private data"); } });
  await f.tick();
  assert.equal(f.writes[1].body.status, "failed");
  assert.deepEqual(f.writes[1].body.result, { error: "maintenance_failed" });
});
