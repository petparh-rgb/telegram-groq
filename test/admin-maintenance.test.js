import test from "node:test";
import assert from "node:assert/strict";
import { createAdminMaintenanceWorker } from "../src/admin-maintenance.js";

function fixture({ ready = true, operation = "archive_batch", claim = true, archive = async () => 12, status = "queued", finish = true } = {}) {
  const writes = [];
  let reads = 0;
  let calls = 0;
  let locked = false;
  const started = '2026-01-01T00:00:00.000Z';
  const tick = createAdminMaintenanceWorker({
    isReady: () => ready,
    now: () => new Date('2026-01-01T00:20:00.000Z'),
    runExclusive: async task => { locked = true; try { return await task(); } finally { locked = false; } },
    db: async (table, query, method, body) => {
      assert.equal(table, "bot_admin_jobs");
      if (!method) { reads++; assert.match(query.or, /status\.eq\.running,started_at\.lt\./); return [{ id: "job", operation, story_id: "story", status, started_at: started }]; }
      assert.equal(locked, true);
      writes.push({ query, body });
      return (writes.length === 1 && !claim) || (writes.length === 2 && !finish) ? [] : [{ id: "job" }];
    },
    archiveBatch: async (id) => { calls++; assert.equal(locked, true); assert.equal(id, "story"); return archive(); },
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
  assert.deepEqual(f.stats(), { reads: 2, calls: 1 });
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

test("reclaims stale running job using its original claim timestamp", async () => {
  const f = fixture({ status: "running" });
  await f.tick();
  assert.equal(f.stats().calls, 1);
  assert.equal(f.writes[0].query.status, "eq.running");
  assert.equal(f.writes[0].query.started_at, "eq.2026-01-01T00:00:00.000Z");
  assert.equal(f.writes[1].query.started_at, "eq.2026-01-01T00:20:00.000Z");
});
test("lost stale claim does not execute archive", async () => {
  const f = fixture({ status: "running", claim: false });
  await f.tick();
  assert.equal(f.stats().calls, 0);
});
test("idle queue does not acquire world lock", async () => {
  const tick = createAdminMaintenanceWorker({
    db: async () => [], isReady: () => true,
    archiveBatch: async () => assert.fail("unexpected archive"),
    runExclusive: async () => assert.fail("unexpected lock"),
    onError: error => { throw error; },
  });
  await tick();
});
