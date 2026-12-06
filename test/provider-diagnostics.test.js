import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyProviderError,
  isTransientProviderFailure,
  createProviderDiagnostic,
  formatProviderDiagnostics,
} from "../src/provider-diagnostics.js";

test("classifies common provider HTTP failures", () => {
  assert.equal(classifyProviderError({ status: 401 }), "authentication");
  assert.equal(classifyProviderError({ status: 429 }), "rate_limited");
  assert.equal(classifyProviderError({ status: 413 }), "request_too_large");
  assert.equal(classifyProviderError({ code: "CONTENT_FILTERED" }), "content_filtered");
  assert.equal(classifyProviderError({ status: 503 }), "upstream_error");
  assert.equal(classifyProviderError({ code: "YANDEX_EMPTY_RESPONSE" }), "upstream_error");
  assert.equal(classifyProviderError({ code: "GROQ_EMPTY_RESPONSE" }), "upstream_error");
  assert.equal(isTransientProviderFailure({ code: "GROQ_EMPTY_RESPONSE" }), true);
});

test("classifies timeout, network, and cooldown failures", () => {
  assert.equal(classifyProviderError({ name: "TimeoutError" }), "timeout");
  assert.equal(classifyProviderError({ code: "ECONNRESET", message: "socket hang up" }), "network");
  assert.equal(classifyProviderError(new Error("provider cooldown is active")), "cooldown");
});

test("diagnostics include only safe metadata and timing", () => {
  const diagnostic = createProviderDiagnostic("groq", {
    status: 429,
    code: "RATE_LIMITED",
    providerDurationMs: 1250,
    retryAfterMs: 30_000,
    message: "secret prompt and API key must never be shown",
  });
  assert.deepEqual(diagnostic, {
    provider: "groq",
    outcome: "failed",
    category: "rate_limited",
    http_status: 429,
    error_code: "RATE_LIMITED",
    duration_ms: 1250,
    retry_after_ms: 30000,
  });
  assert.equal(JSON.stringify(diagnostic).includes("secret prompt"), false);
});

test("reports unconfigured, disabled, and intentionally skipped providers", () => {
  const diagnostics = [
    createProviderDiagnostic("groq", null),
    createProviderDiagnostic("ai_horde", null, { skipped: true }),
    createProviderDiagnostic("gigachat", null, { disabled: true }),
    createProviderDiagnostic("sensenova", { status: 401 }),
  ];
  assert.equal(formatProviderDiagnostics(diagnostics), "groq: не настроен; ai_horde: пропущен для этой задачи; gigachat: отключён настройкой; sensenova: HTTP 401, authentication");
  assert.equal(formatProviderDiagnostics([createProviderDiagnostic("yandex", { code: "YANDEX_EMPTY_RESPONSE", message: "empty" })]), "yandex: upstream_error (YANDEX_EMPTY_RESPONSE)");
});

test("marks upstream, network, and timeout failures as transient but not configuration errors", () => {
  assert.equal(isTransientProviderFailure({ status: 503 }), true);
  assert.equal(isTransientProviderFailure({ code: "YANDEX_EMPTY_RESPONSE" }), true);
  assert.equal(isTransientProviderFailure({ name: "TimeoutError" }), true);
  assert.equal(isTransientProviderFailure({ code: "ECONNRESET", message: "socket hang up" }), true);
  assert.equal(isTransientProviderFailure({ status: 401 }), false);
  assert.equal(isTransientProviderFailure({ status: 400 }), false);
  assert.equal(isTransientProviderFailure({ status: 413 }), false);
});

test("explains why AI Horde is skipped for a long unified scene", () => {
  const diagnostic = createProviderDiagnostic("ai_horde", null, {
    skipped: true,
    skipReason: "лимит вывода 1024 токена недостаточен для общей сцены",
  });
  assert.equal(formatProviderDiagnostics([diagnostic]), "ai_horde: пропущен (лимит вывода 1024 токена недостаточен для общей сцены)");
});

test("recognizes transport failures nested in fetch causes", () => {
  for (const code of ["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"]) {
    assert.equal(classifyProviderError({ cause: { code } }), "timeout");
    assert.equal(isTransientProviderFailure({ cause: { code } }), true);
  }
  for (const code of ["ECONNRESET", "ENOTFOUND", "EPIPE", "UND_ERR_SOCKET"]) {
    assert.equal(classifyProviderError({ cause: { code } }), "network");
    assert.equal(isTransientProviderFailure({ cause: { code } }), true);
  }
  assert.equal(classifyProviderError({ status: 401, cause: { code: "ECONNRESET" } }), "authentication");
});

test("a repeatedly truncated upstream response is classified as transient", () => {
  const error = { code: "SENSENOVA_TRUNCATED_RESPONSE" };
  assert.equal(classifyProviderError(error), "upstream_error");
  assert.equal(isTransientProviderFailure(error), true);
});
