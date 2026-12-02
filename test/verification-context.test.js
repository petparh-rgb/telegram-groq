import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PROVIDER_CONTEXT_CHARS,
  GENERATION_PROVIDER_CONTEXT_CHARS,
  MAX_CONTEXT_VERIFICATION_HINTS_CHARS,
  MAX_DIRECT_VERIFICATION_EVIDENCE_CHARS,
  formatCharacterVerificationEvidence,
  getProviderContextLimit,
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
  const directEvidence = "a".repeat(MAX_DIRECT_VERIFICATION_EVIDENCE_CHARS) + "LATEST";
  const contextHints = "b".repeat(MAX_CONTEXT_VERIFICATION_HINTS_CHARS) + "LATEST_HINT";
  const formatted = formatCharacterVerificationEvidence({ directEvidence, contextHints });
  assert.ok(formatted.includes("LATEST"));
  assert.ok(formatted.includes("LATEST_HINT"));
  assert.ok(!formatted.includes("a".repeat(100)));
  assert.ok(!formatted.includes("b".repeat(100)));
  assert.ok(formatted.length < 5_000);
});
