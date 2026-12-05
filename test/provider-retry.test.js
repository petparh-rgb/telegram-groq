import test from "node:test";
import assert from "node:assert/strict";
import { parseRetryAfterMs } from "../src/provider-retry.js";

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
