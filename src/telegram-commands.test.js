import test from "node:test";
import assert from "node:assert/strict";
import { isMemoryBackfillCommandText } from "./telegram-commands.js";

test("recognizes memory backfill commands with optional bot username and arguments", () => {
  assert.equal(isMemoryBackfillCommandText("/memory_backfill"), true);
  assert.equal(isMemoryBackfillCommandText("/memory_backfill@MemoryBot"), true);
  assert.equal(isMemoryBackfillCommandText("/memory_backfill now"), true);
});

test("does not match ordinary text or similarly prefixed commands", () => {
  assert.equal(isMemoryBackfillCommandText("memory_backfill"), false);
  assert.equal(isMemoryBackfillCommandText("/memory_backfill_extra"), false);
  assert.equal(isMemoryBackfillCommandText("/start"), false);
  assert.equal(isMemoryBackfillCommandText(null), false);
});
