import { performance } from "node:perf_hooks";

export const PROVIDER_CHAIN_TIMEOUT_MS = 120_000;

// Monotonic time prevents wall-clock corrections from extending a request.
export function createProviderDeadline({ timeoutMs = PROVIDER_CHAIN_TIMEOUT_MS, now = () => performance.now() } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2_147_483_647) {
    throw new RangeError("Invalid provider deadline");
  }
  const end = now() + timeoutMs;
  const remainingMs = () => Math.max(0, Math.floor(end - now()));
  function limit(maxMs) {
    if (!Number.isSafeInteger(maxMs) || maxMs <= 0 || maxMs > 2_147_483_647) {
      throw new RangeError("Invalid request timeout");
    }
    const remaining = remainingMs();
    if (remaining === 0) {
      const error = new Error("AI provider chain deadline exceeded");
      error.name = "TimeoutError";
      error.code = "AI_DEADLINE_EXCEEDED";
      throw error;
    }
    return Math.min(maxMs, remaining);
  }
  return {
    remainingMs,
    expired: () => remainingMs() === 0,
    limit,
    signal: maxMs => AbortSignal.timeout(limit(maxMs)),
  };
}
