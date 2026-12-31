import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createProviderDeadline, PROVIDER_CHAIN_TIMEOUT_MS } from "../src/provider-deadline.js";

test("each network attempt gets only the remaining chain budget", () => {
  let clock = 5000;
  const deadline = createProviderDeadline({ timeoutMs: 120000, now: () => clock });
  assert.equal(PROVIDER_CHAIN_TIMEOUT_MS, 120000);
  assert.equal(deadline.limit(45000), 45000);
  clock += 110000;
  assert.equal(deadline.limit(60000), 10000);
  clock += 10000;
  assert.equal(deadline.expired(), true);
  assert.throws(() => deadline.limit(1000), { code: "AI_DEADLINE_EXCEEDED", name: "TimeoutError" });
  assert.throws(() => deadline.signal(1000), { code: "AI_DEADLINE_EXCEEDED" });
});

test("rejects invalid time budgets instead of starting unbounded requests", () => {
  for (const timeoutMs of [0, -1, Infinity, NaN, 0.1, 2147483648]) {
    assert.throws(() => createProviderDeadline({ timeoutMs }), RangeError);
  }
  assert.throws(() => createProviderDeadline().limit(0), RangeError);
});

test("a transport abort signal expires at the smaller remaining budget", async () => {
  const deadline = createProviderDeadline({ timeoutMs: 30 });
  const signal = deadline.signal(10000);
  const keepAlive = setTimeout(() => {}, 1000);
  try {
    await new Promise(resolve => signal.addEventListener("abort", resolve, { once: true }));
    assert.equal(signal.aborted, true);
    assert.equal(signal.reason.name, "TimeoutError");
  } finally { clearTimeout(keepAlive); }
});

test("all configured provider attempts and multi-stage transports share the budget", () => {
  const bot = readFileSync(new URL("../src/bot.js", import.meta.url), "utf8");
  const horde = readFileSync(new URL("../src/ai-horde.js", import.meta.url), "utf8");
  for (const provider of ["groq", "ai_horde", "sensenova", "yandex", "zai", "cloudflare", "gigachat"]) {
    assert.ok(bot.includes('canAttempt("' + provider + '",'));
  }
  assert.match(bot, /createProviderDeadline\(\)/);
  assert.match(bot, /deadline\.limit\(45_000\)/);
  assert.match(bot, /deadline\.limit\(20_000\)/);
  assert.match(bot, /deadline\.signal\(60_000\)/);
  assert.match(bot, /requestYandex\(params, deadline\)/);
  assert.match(bot, /requestGigaChat\(params, deadline\)/);
  assert.match(horde, /deadline\.signal\(AI_HORDE_MODEL_LIST_TIMEOUT_MS\)/);
  assert.match(horde, /deadline\.signal\(timeoutMs\)/);
});

test("background retries share one 30-second budget rather than restarting it", () => {
  let clock = 0;
  const deadline = createProviderDeadline({ timeoutMs: 30_000, now: () => clock });
  assert.equal(deadline.limit(30_000), 30_000);
  clock += 24_000;
  assert.equal(deadline.limit(30_000), 6_000);
  clock += 6_000;
  assert.equal(deadline.expired(), true);
  assert.throws(() => deadline.limit(30_000), { code: "AI_DEADLINE_EXCEEDED" });
});

test("primary background simulation uses a single bounded provider budget and defers transport failures", () => {
  const source = readFileSync(new URL("../src/world-life.js", import.meta.url), "utf8");
  assert.match(source, /const BACKGROUND_PROVIDER_BUDGET_MS = 30_000;/);
  const start = source.indexOf("const backgroundDeadline = createProviderDeadline(");
  const end = source.indexOf("const simulation = normalizeWorldSimulation(parsed", start);
  assert.ok(start >= 0 && end > start);
  const cycle = source.slice(start, end);
  assert.match(cycle, /attempt < 2 && !parsed && !backgroundDeadline\.expired\(\)/);
  assert.match(cycle, /attempt > 0 && !\(await canSimulate\(chatId\)\)/);
  assert.match(cycle, /providerTimeoutMs: backgroundDeadline\.limit\(BACKGROUND_PROVIDER_BUDGET_MS\)/);
  assert.match(cycle, /deferring retry[\s\S]*?break;/);
  assert.equal((cycle.match(/createProviderDeadline\(/g) || []).length, 1);
});

test("continuity retries share the configured total budget and preserve existing save fallback",()=>{
 const source=readFileSync(new URL("../src/bot.js",import.meta.url),"utf8");
 const start=source.indexOf("async function updateSceneContinuityState(");
 const end=source.indexOf("async function generateGroupSceneContributions(",start);
 const body=source.slice(start,end);
 assert.match(body,/createProviderDeadline\(\{timeoutMs:providerTimeoutMs\}\)/);
 assert.match(body,/attempt <= maxAttempts && !continuityDeadline\?\.expired\(\)/);
 assert.match(body,/providerTimeoutMs:continuityDeadline\.limit\(providerTimeoutMs\)/);
 assert.match(body,/if \(attempt === maxAttempts \|\| continuityDeadline\?\.expired\(\)\) break/);
 assert.match(body,/if \(!state\) \{/);
 assert.match(body,/"story_scene_states"/);
});
