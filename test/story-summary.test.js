import test from "node:test";
import assert from "node:assert/strict";
import { getNextStorySummaryBatch } from "../src/story-summary.js";

test("story summary waits until the minimum number of new messages exists", () => {
  assert.equal(getNextStorySummaryBatch(20, 29), null);
  assert.deepEqual(getNextStorySummaryBatch(20, 30), { offset: 20, limit: 10 });
});

test("story summary pagination processes large backlogs in bounded chronological batches", () => {
  assert.deepEqual(getNextStorySummaryBatch(200, 1250), { offset: 200, limit: 200 });
  assert.deepEqual(getNextStorySummaryBatch(1200, 1250), { offset: 1200, limit: 50 });
});

test("story summary cursor is clamped when the underlying message count shrinks", () => {
  assert.equal(getNextStorySummaryBatch(120, 100), null);
});

test("story summary batch settings are normalized safely", () => {
  assert.deepEqual(getNextStorySummaryBatch(-10, 25, 0, 0), { offset: 0, limit: 25 });
});


test("final story-summary flush includes a short trailing batch", () => {
  assert.deepEqual(getNextStorySummaryBatch(120, 125, 200, 1), { offset: 120, limit: 5 });
});
