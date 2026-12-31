import { performance } from "node:perf_hooks";
import { createProviderDeadline } from "./provider-deadline.js";

export const CITY_PLANNER_BUDGET = { totalMs: 30_000, attemptMs: 12_000 };
export const CITY_VERIFIER_BUDGET = { totalMs: 52_000, attemptMs: 18_000 };

// Foreground story transport: keep a bounded wait across continuations.
// Existing safety checks, provider order and saved context are unchanged.
export const STORY_REPLY_BUDGET = Object.freeze({ totalMs: 30_000, attemptMs: 12_000 });
export function createStoryReplyLimits({ ordinary = false, now } = {}) {
  const stage = createProviderDeadline({ timeoutMs: STORY_REPLY_BUDGET.totalMs, now });
  return requested => ({
    providerTimeoutMs: stage.limit(STORY_REPLY_BUDGET.totalMs),
    providerAttemptTimeoutMs: STORY_REPLY_BUDGET.attemptMs,
    max_tokens: ordinary ? Math.min(requested, 600) : requested,
  });
}


/** No model-based plan where the active responder set is already determinate. */
export function buildCityFastPlan({characters, text, resolution, arrivals = []}) {
  if (!Array.isArray(characters) || characters.length < 1 || characters.length > 3 || arrivals.length) return null;
  const ids = characters.map(item => String(item?.id || ""));
  if (new Set(ids).size !== ids.length || !ids.every(id => /^[A-Za-z0-9_-]+$/.test(id))) return null;
  if (characters.length === 1) {
    return "ОТВЕЧАЮТ: " + ids[0] + "\nПродолжай по текущей сцене и последней реплике, не выдумывая действия игрока.";
  }
  const input = String(text || "").trim();
  if (!input || input.length > 380 || /[*\n\r]/.test(input) || resolution?.ambiguous?.length) return null;
  const mentions = resolution?.mentions;
  if (!Array.isArray(mentions) || mentions.length !== 1 || !ids.includes(String(mentions[0].id))) return null;
  const addressed = String(mentions[0].matchedText || "").toLocaleLowerCase("ru-RU").replace(/\s+/gu," ").replace(/ё/g,"е");
  const direct = input.match(/^\s*([^,:!?—]{1,70}?)\s*[,：:—]/u)?.[1];
  if (!addressed || String(direct || "").trim().toLocaleLowerCase("ru-RU").replace(/\s+/gu," ").replace(/ё/g,"е") !== addressed) return null;
  return "ОТВЕЧАЮТ: " + ids.join(", ") +
    "\n" + "Прямой адресат распознан по текущей реплике: [ID: " + String(mentions[0].id) + "]. " +
    "Не исключай других присутствующих; они реагируют только по фактической текущей сцене.";
}

/** Includes all providers and format retries under one monotonic stage deadline. */
export function createCityStageLimits(budget, now) {
  const stage = createProviderDeadline({timeoutMs:budget.totalMs, now});
  return () => ({
    providerTimeoutMs: stage.limit(budget.totalMs),
    providerAttemptTimeoutMs: budget.attemptMs,
    skipSenseNovaLengthRetry: true,
  });
}

export function createCityStageRecorder({log = console.info, now = () => performance.now(), source = "mini_app"} = {}) {
  const started = now();
  const report = row => { try { log({source,...row}); } catch {/* Measurement is optional. */} };
  return {
    async step(stage, work) {
      const t = now();
      let status = "ok";
      try { return await work(); }
      catch (error) { status = error?.code === "AI_DEADLINE_EXCEEDED" ? "deadline" : "failed"; throw error; }
      finally { report({stage,status,elapsedMs:Math.round(now()-t)}); }
    },
    event(stage, extra = {}) { report({stage,elapsedMs:Math.round(now()-started),...extra}); },
  };
}

/**
 * Coalesce short-lived archive requests by story and run only one in flight.
 * The persistent archive cursor (not this queue) makes interrupted work retryable.
 */
export function createCityDeferredArchive({run, canStart = () => true, onError = () => {}, delayMs = 7_000,
  schedule = (task,delay) => setTimeout(task,delay)}) {
  const pending = new Map();
  let active = false;
  let timer = null;
  const arm = () => {
    if (timer !== null || active || !pending.size) return;
    timer = schedule(async () => {
      timer = null;
      if (!canStart()) { arm(); return; }
      const [id, task] = pending.entries().next().value;
      pending.delete(id);
      active = true;
      try { await run(task.story, {flushAll:task.flushAll,maxMessageId:task.maxMessageId}); }
      catch (error) { onError(error); }
      finally { active = false; arm(); }
    }, delayMs);
    timer?.unref?.();
  };
  return {
    enqueue(story, {flushAll = false, maxMessageId} = {}) {
      const id = String(story?.id || "");
      if (!id || !/^\d{1,19}$/.test(maxMessageId || "")) return;
      const prior = pending.get(id);
      const latest = prior && BigInt(prior.maxMessageId)>BigInt(maxMessageId) ? prior : {story,maxMessageId};
      pending.set(id,{...latest,flushAll:flushAll || Boolean(prior?.flushAll)});
      arm();
    },
  };
}
