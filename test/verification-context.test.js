import test from "node:test";
import assert from "node:assert/strict";
import { limitProviderMessages } from "../src/story-context.js";
import {
  DEFAULT_PROVIDER_CONTEXT_CHARS,
  GENERATION_PROVIDER_CONTEXT_CHARS,
  MAX_CONTEXT_VERIFICATION_HINTS_CHARS,
  MAX_DIRECT_VERIFICATION_EVIDENCE_CHARS,
  GENERATION_SYSTEM_CONTEXT_CHARS,
  formatCharacterVerificationEvidence,
  getProviderContextLimit,
  getProviderSystemContextLimit,
} from "../src/verification-context.js";

test("Qwen generation uses a smaller input context to reduce token-per-minute failures", () => {
  assert.equal(getProviderContextLimit("qwen/qwen3.8-27b"), GENERATION_PROVIDER_CONTEXT_CHARS);
  assert.equal(GENERATION_PROVIDER_CONTEXT_CHARS, 12_500);
  assert.equal(getProviderContextLimit("openai/gpt-oss-20b"), DEFAULT_PROVIDER_CONTEXT_CHARS);
  assert.equal(DEFAULT_PROVIDER_CONTEXT_CHARS, 18_000);
});

test("verification evidence clearly separates proof from contextual hints", () => {
  const formatted = formatCharacterVerificationEvidence({
    directEvidence: "DIRECT: confirmed event",
    contextHints: "HINT: scene summary",
  });
  assert.match(formatted, /ПРЯМЫЕ ИСТОЧНИКИ — ЕДИНСТВЕННОЕ ДОКАЗАТЕЛЬСТВО/);
  assert.match(formatted, /DIRECT: confirmed event/);
  assert.match(formatted, /КОНТЕКСТНЫЕ ПОДСКАЗКИ — НЕ ДОКАЗАТЕЛЬСТВО/);
  assert.match(formatted, /HINT: scene summary/);
});

test("verification evidence is bounded and keeps the newest source material", () => {
  const directEvidence = "VERY_OLD_DIRECT_BEGIN" + "x".repeat(4_000) + "LATEST";
  const contextHints = "VERY_OLD_HINT_BEGIN" + "y".repeat(1_000) + "LATEST_HINT";
  const formatted = formatCharacterVerificationEvidence({ directEvidence, contextHints });
  assert.ok(formatted.includes("LATEST"));
  assert.ok(formatted.includes("LATEST_HINT"));
  assert.ok(!formatted.includes("VERY_OLD_DIRECT_BEGIN"));
  assert.ok(!formatted.includes("VERY_OLD_HINT_BEGIN"));
  assert.ok(formatted.length <= MAX_DIRECT_VERIFICATION_EVIDENCE_CHARS + MAX_CONTEXT_VERIFICATION_HINTS_CHARS + 200);
});

test("Qwen compaction preserves a larger share of system instructions", () => {
  assert.equal(getProviderSystemContextLimit("qwen/qwen3.8-27b"), GENERATION_SYSTEM_CONTEXT_CHARS);
  assert.equal(GENERATION_SYSTEM_CONTEXT_CHARS, 9_500);
  assert.equal(getProviderSystemContextLimit("openai/gpt-oss-20b"), null);

  const limited = limitProviderMessages([
    { role: "system", content: "S".repeat(9_000) },
    { role: "user", content: "U".repeat(10_000) },
  ], GENERATION_PROVIDER_CONTEXT_CHARS, {
    systemBudgetChars: GENERATION_SYSTEM_CONTEXT_CHARS,
  });

  assert.ok(limited[0].content.length <= GENERATION_SYSTEM_CONTEXT_CHARS);
  assert.ok(limited[0].content.length > 7_500);
  assert.ok(limited[1].content.length > 2_500);
  assert.ok(limited.reduce((sum, message) => sum + message.content.length, 0) <= GENERATION_PROVIDER_CONTEXT_CHARS);
  assert.equal(limited.at(-1).role, "user");
});

test("the turn verifier retains archived and phone evidence alongside a long current scene", () => {
  const output = formatCharacterVerificationEvidence({
    archivedEvidence: "HISTORICAL_PROMISE\n" + "A".repeat(2200),
    directEvidence: "EARLIEST_CURRENT\n" + "C".repeat(5500) + "\nLATEST_CURRENT",
    phoneEvidence: "P".repeat(600) + "PHONE_FOLLOWUP",
  });
  assert.match(output, /HISTORICAL_PROMISE/);
  assert.match(output, /LATEST_CURRENT/);
  assert.match(output, /PHONE_FOLLOWUP/);
  assert.doesNotMatch(output, /EARLIEST_CURRENT/);
  assert.ok(output.length <= MAX_DIRECT_VERIFICATION_EVIDENCE_CHARS + 200);
});
