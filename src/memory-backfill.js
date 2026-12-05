import { classifyProviderError } from "./provider-diagnostics.js";

export async function runLegacyMemoryBackfill({
  stories = [],
  loadStory,
  withLock,
  archiveStoryFacts,
  reconcileStoryFacts,
  shouldUpdateSummary,
  updateStorySummary,
  createLongTermMemory,
  createStoryMemoryIfMissing,
  onProgress = async () => {},
  onStoryFailure,
  maxArchiveBatchesPerStory = 500,
  maxSummaryBatchesPerStory = 500,
  maxOperationAttempts = 4,
  retryDelaysMs = [2_000, 10_000, 30_000],
  maxRetryDelayMs = 900_000,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  if (typeof loadStory !== "function") throw new TypeError("loadStory is required");
  if (typeof archiveStoryFacts !== "function") throw new TypeError("archiveStoryFacts is required");
  if (typeof updateStorySummary !== "function") throw new TypeError("updateStorySummary is required");
  if (typeof createLongTermMemory !== "function") throw new TypeError("createLongTermMemory is required");
  if (!Number.isInteger(maxArchiveBatchesPerStory) || maxArchiveBatchesPerStory < 1) {
    throw new TypeError("maxArchiveBatchesPerStory must be a positive integer");
  }
  if (!Number.isInteger(maxSummaryBatchesPerStory) || maxSummaryBatchesPerStory < 1) {
    throw new TypeError("maxSummaryBatchesPerStory must be a positive integer");
  }
  if (!Number.isInteger(maxOperationAttempts) || maxOperationAttempts < 1) {
    throw new TypeError("maxOperationAttempts must be a positive integer");
  }
  if (!Array.isArray(retryDelaysMs) || retryDelaysMs.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new TypeError("retryDelaysMs must contain non-negative numbers");
  }
  if (!Number.isFinite(maxRetryDelayMs) || maxRetryDelayMs < 0 || typeof sleep !== "function") {
    throw new TypeError("maxRetryDelayMs and sleep are invalid");
  }

  const result = {
    totalStories: Array.isArray(stories) ? stories.length : 0,
    completedStories: 0,
    skippedStories: 0,
    failedStories: 0,
    archivedMessages: 0,
    archiveBatches: 0,
    summariesUpdated: 0,
    // memoriesUpdated is retained as a compatibility total, but now counts
    // confirmed writes only (created + updated), never model-call attempts.
    memoriesUpdated: 0,
    longTermMemoryAttempts: 0,
    longTermMemoriesCreated: 0,
    longTermMemoriesUpdated: 0,
    longTermMemoryNoops: 0,
    storyMemoriesCreated: 0,
    worldFactsReconciled: 0,
    failures: [],
  };

  const runLocked = async (chatId, task) => {
    if (typeof withLock === "function" && (chatId === null || chatId === undefined || chatId === "")) {
      throw new TypeError("A chat ID is required for memory backfill locking");
    }

    for (let attempt = 1; attempt <= maxOperationAttempts; attempt += 1) {
      try {
        return await (typeof withLock === "function" ? withLock(chatId, task) : task());
      } catch (error) {
        const category = classifyProviderError(error);
        const retryable = ["cooldown", "rate_limited", "timeout", "network", "upstream_error"].includes(category)
          || /invalid json|empty response/i.test(String(error?.message || ""));
        if (!retryable || attempt >= maxOperationAttempts) throw error;

        const configuredDelay = Number(retryDelaysMs[attempt - 1] ?? retryDelaysMs.at(-1) ?? 0);
        const providerDelay = Number(error?.retryAfterMs);
        const delay = Math.min(
          maxRetryDelayMs,
          Math.max(configuredDelay, Number.isFinite(providerDelay) ? providerDelay : 0)
        );
        console.warn("Memory backfill operation will retry", {
          attempt,
          nextAttempt: attempt + 1,
          maxAttempts: maxOperationAttempts,
          category,
          delayMs: delay,
        });
        await sleep(delay);
      }
    }
    throw new Error("Memory backfill retry loop ended unexpectedly");
  };
  const reportProgress = async (event) => {
    try {
      await onProgress(event);
    } catch {
      // A Telegram progress notification must not abort persistent memory work.
    }
  };

  for (let index = 0; index < result.totalStories; index += 1) {
    const candidate = stories[index] || {};
    const storyId = String(candidate.id || "");
    const title = String(candidate.title || "Без названия").slice(0, 120);
    const chatId = candidate.chat_id ?? candidate.chatId;
    const storyResult = {
      storyId,
      title,
      status: "completed",
      archivedMessages: 0,
      archiveBatches: 0,
      summariesUpdated: 0,
      memoriesUpdated: 0,
      longTermMemoryAttempts: 0,
      longTermMemoriesCreated: 0,
      longTermMemoriesUpdated: 0,
      longTermMemoryNoops: 0,
      error: null,
    };

    try {
      if (!storyId) throw new TypeError("Story ID is missing");
      const story = await runLocked(chatId, () => loadStory(candidate));
      if (!story) {
        result.skippedStories += 1;
        storyResult.status = "skipped";
        await reportProgress({ index: index + 1, total: result.totalStories, ...storyResult });
        continue;
      }

      let batches = 0;
      while (true) {
        if (batches >= maxArchiveBatchesPerStory) {
          throw new Error("Fact archive exceeded the per-story batch safety limit");
        }
        const processed = await runLocked(chatId, () => archiveStoryFacts(story, { flushAll: true }));
        if (!Number.isInteger(processed) || processed < 0) {
          throw new Error("Fact archive returned an invalid processed-message count");
        }
        if (processed === 0) break;
        batches += 1;
        storyResult.archiveBatches = batches;
        storyResult.archivedMessages += processed;
        result.archiveBatches += 1;
        result.archivedMessages += processed;
      }

      // Restore archived facts to the shared-world ledger as part of historical backfill.
      if (typeof reconcileStoryFacts === "function") {
        const reconciled = await runLocked(chatId, () => reconcileStoryFacts(story));
        result.worldFactsReconciled += Math.max(0, Number(reconciled?.total) || 0);
      }

      if (typeof shouldUpdateSummary !== "function") {
        const updated = await runLocked(chatId, () => updateStorySummary(story, { flushAll: true }));
        if (updated !== null && updated !== undefined && updated !== false) {
          storyResult.summariesUpdated = 1;
          result.summariesUpdated += 1;
        }
      } else {
        while (await runLocked(chatId, () => shouldUpdateSummary(story))) {
          if (storyResult.summariesUpdated >= maxSummaryBatchesPerStory) {
            throw new Error("Story summary exceeded the per-story batch safety limit");
          }
          const updated = await runLocked(chatId, () => updateStorySummary(story, { flushAll: true }));
          if (updated === null || updated === undefined || updated === false) {
            throw new Error("Story summary did not advance while pending messages remained");
          }
          storyResult.summariesUpdated += 1;
          result.summariesUpdated += 1;
        }
      }

      for (const character of Array.isArray(story.characters) ? story.characters : []) {
        if (typeof createStoryMemoryIfMissing === "function") {
          const created = await runLocked(chatId, () => createStoryMemoryIfMissing(story, character));
          if (created) result.storyMemoriesCreated += 1;
        }
        storyResult.longTermMemoryAttempts += 1;
        result.longTermMemoryAttempts += 1;
        const memoryOutcome = await runLocked(chatId, () => createLongTermMemory(story, character));
        const memoryStatus = typeof memoryOutcome === "string"
          ? memoryOutcome
          : memoryOutcome?.status;
        if (memoryStatus === "created") {
          storyResult.longTermMemoriesCreated += 1;
          result.longTermMemoriesCreated += 1;
          storyResult.memoriesUpdated += 1;
          result.memoriesUpdated += 1;
        } else if (memoryStatus === "updated") {
          storyResult.longTermMemoriesUpdated += 1;
          result.longTermMemoriesUpdated += 1;
          storyResult.memoriesUpdated += 1;
          result.memoriesUpdated += 1;
        } else {
          storyResult.longTermMemoryNoops += 1;
          result.longTermMemoryNoops += 1;
        }
      }

      result.completedStories += 1;
    } catch (error) {
      result.failedStories += 1;
      storyResult.status = "failed";
      storyResult.error = String(error?.message || "Unknown error").slice(0, 180);
      result.failures.push({ storyId, title, error: storyResult.error });
      if (typeof onStoryFailure === "function") {
        try {
          await onStoryFailure({ storyId, title, error: storyResult.error });
        } catch {
          // Failure reporting must never interrupt recovery of later stories.
        }
      }
    }

    await reportProgress({ index: index + 1, total: result.totalStories, ...storyResult });
  }

  return result;
}