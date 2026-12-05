import test from "node:test";
import assert from "node:assert/strict";
import { runLegacyMemoryBackfill } from "../src/memory-backfill.js";

test("backfills archive batches before summaries and per-character long-term memories", async () => {
  const events = [];
  const remaining = new Map([["story-1", [20, 7, 0]]]);
  let summariesRemaining = 3;
  const result = await runLegacyMemoryBackfill({
    stories: [{ id: "story-1", title: "Старая история", chat_id: "world", message_count: 27 }],
    withLock: async (chatId, task) => {
      assert.equal(chatId, "world");
      events.push("lock");
      return task();
    },
    loadStory: async () => ({
      id: "story-1",
      title: "Старая история",
      characters: [{ id: "a" }, { id: "b" }],
    }),
    archiveStoryFacts: async (story, options) => {
      assert.equal(options.flushAll, true);
      events.push("archive");
      return remaining.get(story.id).shift();
    },
    reconcileStoryFacts: async (story) => {
      events.push("reconcile:" + story.id);
      return { total: 14, upserted: 14 };
    },
    shouldUpdateSummary: async () => summariesRemaining > 0,
    updateStorySummary: async (_story, options) => {
      assert.equal(options.flushAll, true);
      summariesRemaining -= 1;
      events.push("summary");
      return "updated";
    },
    createStoryMemoryIfMissing: async (_story, character) => {
      events.push("storyMemory:" + character.id);
      return character.id === "a";
    },
    createLongTermMemory: async (_story, character) => {
      events.push("memory:" + character.id);
      return character.id === "a" ? "created" : "updated";
    },
  });

  assert.deepEqual(result, {
    totalStories: 1,
    completedStories: 1,
    skippedStories: 0,
    failedStories: 0,
    archivedMessages: 27,
    archiveBatches: 2,
    summariesUpdated: 3,
    memoriesUpdated: 2,
    longTermMemoryAttempts: 2,
    longTermMemoriesCreated: 1,
    longTermMemoriesUpdated: 1,
    longTermMemoryNoops: 0,
    storyMemoriesCreated: 1,
    worldFactsReconciled: 14,
    failures: [],
  });
  assert.deepEqual(events.filter((item) => item !== "lock"), [
    "archive",
    "archive",
    "archive",
    "reconcile:story-1",
    "summary",
    "summary",
    "summary",
    "storyMemory:a",
    "memory:a",
    "storyMemory:b",
    "memory:b",
  ]);
});

test("continues after an individual story fails and reports it", async () => {
  const reportedFailures = [];
  const result = await runLegacyMemoryBackfill({
    stories: [
      { id: "bad", title: "С ошибкой", chat_id: "world" },
      { id: "good", title: "Успешная", chat_id: "world" },
    ],
    loadStory: async (candidate) => {
      if (candidate.id === "bad") throw new Error("archive source unavailable");
      return { id: "good", characters: [] };
    },
    archiveStoryFacts: async () => 0,
    shouldUpdateSummary: async () => false,
    updateStorySummary: async () => {},
    createLongTermMemory: async () => "skipped",
    onStoryFailure: async (failure) => reportedFailures.push(failure),
  });

  assert.equal(result.failedStories, 1);
  assert.equal(result.completedStories, 1);
  assert.equal(result.failures[0].storyId, "bad");
  assert.equal(result.failures[0].error, "archive source unavailable");
  assert.deepEqual(reportedFailures, [{
    storyId: "bad",
    title: "С ошибкой",
    error: "archive source unavailable",
  }]);
});

test("skips stories that cannot be loaded and enforces a finite archive batch limit", async () => {
  const skipped = await runLegacyMemoryBackfill({
    stories: [{ id: "missing", chat_id: "world" }],
    loadStory: async () => null,
    archiveStoryFacts: async () => 0,
    updateStorySummary: async () => {},
    createLongTermMemory: async () => {},
  });
  assert.equal(skipped.skippedStories, 1);

  let calls = 0;
  const limited = await runLegacyMemoryBackfill({
    stories: [{ id: "loop", chat_id: "world" }],
    loadStory: async () => ({ id: "loop", characters: [] }),
    archiveStoryFacts: async () => { calls += 1; return 20; },
    updateStorySummary: async () => {},
    createLongTermMemory: async () => {},
    maxArchiveBatchesPerStory: 2,
  });
  assert.equal(calls, 2);
  assert.equal(limited.failedStories, 1);
  assert.match(limited.failures[0].error, /safety limit/i);
});

test("fails safely when summary backfill does not advance", async () => {
  const result = await runLegacyMemoryBackfill({
    stories: [{ id: "stuck", chat_id: "world" }],
    loadStory: async () => ({ id: "stuck", characters: [] }),
    archiveStoryFacts: async () => 0,
    shouldUpdateSummary: async () => true,
    updateStorySummary: async () => null,
    createLongTermMemory: async () => {},
  });
  assert.equal(result.failedStories, 1);
  assert.match(result.failures[0].error, /did not advance/i);
});


test("retries transient provider cooldowns without repeating completed archive work", async () => {
  let memoryCalls = 0;
  let archiveCalls = 0;
  const delays = [];
  const result = await runLegacyMemoryBackfill({
    stories: [{ id: "retry", title: "С восстановлением", chat_id: "world" }],
    loadStory: async () => ({ id: "retry", characters: [{ id: "a" }] }),
    archiveStoryFacts: async () => {
      archiveCalls += 1;
      return archiveCalls === 1 ? 12 : 0;
    },
    shouldUpdateSummary: async () => false,
    updateStorySummary: async () => {},
    createLongTermMemory: async () => {
      memoryCalls += 1;
      if (memoryCalls < 3) {
        const error = new Error("provider rate limited");
        error.status = 429;
        error.retryAfterMs = 0;
        throw error;
      }
    },
    maxOperationAttempts: 4,
    retryDelaysMs: [0, 0, 0],
    sleep: async (delay) => delays.push(delay),
  });

  assert.equal(result.completedStories, 1);
  assert.equal(result.failedStories, 0);
  assert.equal(result.archivedMessages, 12);
  assert.equal(archiveCalls, 2);
  assert.equal(memoryCalls, 3);
  assert.deepEqual(delays, [0, 0]);
});

test("does not retry permanent provider errors", async () => {
  let calls = 0;
  const result = await runLegacyMemoryBackfill({
    stories: [{ id: "permanent", title: "Ошибка доступа", chat_id: "world" }],
    loadStory: async () => ({ id: "permanent", characters: [{ id: "a" }] }),
    archiveStoryFacts: async () => 0,
    shouldUpdateSummary: async () => false,
    updateStorySummary: async () => {},
    createLongTermMemory: async () => {
      calls += 1;
      const error = new Error("invalid credentials");
      error.status = 401;
      throw error;
    },
    retryDelaysMs: [0, 0, 0],
    sleep: async () => {},
  });

  assert.equal(calls, 1);
  assert.equal(result.failedStories, 1);
  assert.equal(result.completedStories, 0);
});

test("counts skipped long-term memory generation as a no-op, not a saved memory", async () => {
  const result = await runLegacyMemoryBackfill({
    stories: [{ id: "no-op", title: "Без значимых фактов", chat_id: "world" }],
    loadStory: async () => ({ id: "no-op", characters: [{ id: "a" }, { id: "b" }] }),
    archiveStoryFacts: async () => 0,
    shouldUpdateSummary: async () => false,
    updateStorySummary: async () => {},
    createLongTermMemory: async (_story, character) =>
      character.id === "a" ? { status: "skipped", reason: "no_relevant_memory" } : { status: "updated" },
  });

  assert.equal(result.longTermMemoryAttempts, 2);
  assert.equal(result.longTermMemoryNoops, 1);
  assert.equal(result.longTermMemoriesUpdated, 1);
  assert.equal(result.longTermMemoriesCreated, 0);
  assert.equal(result.memoriesUpdated, 1);
});
