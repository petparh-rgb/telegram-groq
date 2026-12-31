import test from "node:test";
import assert from "node:assert/strict";
import { parseRetryAfterMs, providerRetryDelayMs, createQuotaCooldown, extendProviderCooldown, getSenseNovaTokenBudgets } from "../src/provider-retry.js";

test("compound reset durations", () => {
  assert.equal(parseRetryAfterMs({"x-ratelimit-reset-tokens":"1h2m3.5s"}), 3723500);
  assert.equal(parseRetryAfterMs({"x-ratelimit-reset-requests":"1s500ms"}), 1500);
});
test("wait for longer of request and token limits", () => {
  assert.equal(parseRetryAfterMs({"Retry-After":"2","x-ratelimit-reset-requests":"3s","x-ratelimit-reset-tokens":"5m"}),300000);
});
test("HTTP date uses supplied clock", () => {
  const now = Date.parse("2026-01-01T00:00:00Z");
  assert.equal(parseRetryAfterMs({"Retry-After":"Thu, 01 Jan 2026 00:01:30 GMT"},now),90000);
});
test("missing and invalid headers use safe fallback", () => {
  assert.equal(parseRetryAfterMs(null),60000);
  assert.equal(parseRetryAfterMs({"x-ratelimit-reset-tokens":"invalid"}),60000);
  assert.equal(parseRetryAfterMs({"Retry-After":"0"}),1000);
});

test("uses explicit retry delay from quota response body even without headers",()=>{
  assert.equal(providerRetryDelayMs({status:429,message:"Rate limit reached for model qwen. Please try again in 24m38.304s."},0),1478304);
  assert.equal(providerRetryDelayMs({status:429,headers:{"retry-after":"120"},message:"Please try again in 5s."},0),120000);
  assert.equal(providerRetryDelayMs({status:429,message:"Used 199403 tokens; limit 200000"},0),60000);
});
test("model-specific quota does not suspend another model",()=>{
  let t=1000;
  const state=createQuotaCooldown({now:()=>t});
  state.record({status:429,message:"Rate limit reached for model qwen. Please try again in 5m."},"qwen");
  assert.equal(state.remaining("qwen"),300000);
  assert.equal(state.remaining("other"),0);
  t+=300001;
  assert.equal(state.remaining("qwen"),0);
});
test("unknown rate limits suspend the provider and shorter concurrent failures do not erase longer cooldowns",()=>{
  let t=0;
  const state=createQuotaCooldown({now:()=>t});
  state.record({status:429,headers:{"retry-after":"300"},message:"Account quota reached"},"first");
  t=1000;
  state.record({status:429,headers:{"retry-after":"60"}},"second");
  assert.equal(state.remaining("first"),299000);
  assert.equal(state.remaining("third"),299000);
  state.recordTransient();
  assert.equal(state.remaining("first"),299000);
});
test("request-size cooldown is model-local",()=>{
  const state=createQuotaCooldown({now:()=>0});
  assert.equal(state.record({status:413},"small"),60000);
  assert.equal(state.remaining("small"),60000);
  assert.equal(state.remaining("large"),0);
});

test("an explicit short retry delay takes precedence over the missing-header fallback", () => {
  const error = { status: 429, message: "Please try again in 5s." };
  assert.equal(providerRetryDelayMs(error, 0), 5000);
  assert.equal(providerRetryDelayMs({ ...error, headers: { "Retry-After": "9" } }, 0), 9000);
});

test("only the exact model named in the rate-limit message gets a scoped cooldown", () => {
  const state = createQuotaCooldown({ now: () => 0 });
  state.record({ status: 429, message: "Rate limit reached for model qwen3.5-large." }, "qwen3.5");
  assert.equal(state.remaining("other"), 60_000);

  const scoped = createQuotaCooldown({ now: () => 0 });
  scoped.record({ status: 429, message: "Rate limit reached for model \"vendor/qwen3.5-large\" in organization." }, "vendor/qwen3.5-large");
  assert.equal(scoped.remaining("vendor/qwen3.5-large"), 60_000);
  assert.equal(scoped.remaining("other"), 0);
});

test("provider pauses cannot be shortened by concurrent or late failures",()=>{
 const now=1000,until=extendProviderCooldown(0,300000,now);
 assert.equal(until,301000);
 assert.equal(extendProviderCooldown(until,60000,now+1000),until);
 assert.equal(extendProviderCooldown(until,600000,now+2000),603000);
 assert.equal(extendProviderCooldown(until,NaN,now),until);
 assert.equal(extendProviderCooldown(until,-1,now),until);
 assert.equal(extendProviderCooldown(until,5000,until+1000),until+6000);
});

test("SenseNova truncation retries strictly increase the budget without exceeding the cap",()=>{
 assert.deepEqual(getSenseNovaTokenBudgets(undefined),{initial:4096,retry:6144});
 assert.deepEqual(getSenseNovaTokenBudgets(2048),{initial:4096,retry:6144});
 assert.deepEqual(getSenseNovaTokenBudgets(7000),{initial:7000,retry:8192});
 assert.deepEqual(getSenseNovaTokenBudgets(8191),{initial:8191,retry:8192});
 assert.deepEqual(getSenseNovaTokenBudgets(8192),{initial:8192,retry:null});
 assert.deepEqual(getSenseNovaTokenBudgets(10000),{initial:8192,retry:null});
});

test("oversized request cooldown respects headers but does not block unrelated models",()=>{
 const state=createQuotaCooldown({now:()=>0});
 const delay=state.record({status:429,message:"Request too large for model `qwen/qwen3.8-27b` in organization. Limit 1000, Requested 1003.",headers:{"x-ratelimit-reset-tokens":"3h"}},"qwen/qwen3.8-27b");
 assert.equal(delay,10800000);
 assert.equal(state.remaining("qwen/qwen3.8-27b"),10800000);
 assert.equal(state.remaining("openai/gpt-oss-20b"),0);
});

test("short attempt backoff avoids repeated full timeouts, never hides real quota or filter results", async()=>{
 const {createShortAttemptBackoff}=await import("../src/provider-retry.js");
 let now=0;const state=createShortAttemptBackoff({now:()=>now});
 const event={attemptMs:12000,durationMs:12002,category:"timeout",chainExpired:false};
 assert.equal(state.record("p",{...event,category:"content_filtered"}),0);
 assert.equal(state.record("p",{...event,chainExpired:true}),0);
 assert.equal(state.record("p",{...event,durationMs:4000}),0);
 assert.equal(state.record("p",event),30000);
 assert.equal(state.remaining("p",12000),30000);
 assert.equal(state.remaining("p",45000),0);
 assert.equal(state.remaining("p",undefined),0);
 assert.equal(state.remaining("q",12000),0);
 now=30001;assert.equal(state.remaining("p",12000),0);
});

test("a timeout on shorter transport budget cannot suspend a longer attempt",async()=>{
 const {createShortAttemptBackoff}=await import("../src/provider-retry.js");
 const state=createShortAttemptBackoff({now:()=>0});
 state.record("p",{attemptMs:5200,durationMs:5201,category:"timeout",chainExpired:false});
 assert.equal(state.remaining("p",5200),30000);
 assert.equal(state.remaining("p",12000),0);
});
