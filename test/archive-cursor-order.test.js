import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { selectFactArchiveBatch, buildFactArchiveCursorFilter } from "../src/fact-archive.js";

test("batch selection preserves numeric ID ordering at identical timestamps", () => {
  const rows = [9, 10, 11].map(id => ({ id, created_at: "2026-01-01T10:00:00.000123Z" }));
  const batch = selectFactArchiveBatch(rows, 2, true);
  assert.deepEqual(batch.map(row => row.id), [9, 10]);
  assert.equal(buildFactArchiveCursorFilter({
    last_processed_created_at: batch[1].created_at,
    last_processed_message_id: String(batch[1].id),
  }).or, "(created_at.gt.2026-01-01T10:00:00.000123Z,and(created_at.eq.2026-01-01T10:00:00.000123Z,id.gt.10))");
});

test("archive worker preserves PostgreSQL ordering without JavaScript re-sort", () => {
  const source = readFileSync(new URL("../src/bot.js", import.meta.url), "utf8");
  const start = source.indexOf("async function archiveStoryFacts(");
  const end = source.indexOf("let batch = selectFactArchiveBatch", start);
  assert.ok(start >= 0 && end > start);
  const block = source.slice(start, end);
  assert.match(block, /order: "created_at\.asc,id\.asc"/);
  assert.match(block, /const pending = loadedMessages\s*\.filter\(/);
  assert.doesNotMatch(block, /\.sort\(|Date\.parse\(|localeCompare\(/);
});
