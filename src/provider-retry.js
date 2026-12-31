export function getHeader(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === "function") return headers.get(name);
  const key = Object.keys(headers).find(item => item.toLowerCase() === name.toLowerCase());
  return key ? String(headers[key]) : null;
}

function parseResetDuration(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return null;
  if (/^\d+(?:\.\d+)?$/.test(raw)) return Number(raw) * 1000;
  if (!/^(?:\d+(?:\.\d+)?(?:ms|s|m|h|d))+$/.test(raw)) return null;
  const multipliers = { ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 };
  let total = 0;
  for (const match of raw.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h|d)/g)) {
    total += Number(match[1]) * multipliers[match[2]];
  }
  return Number.isFinite(total) ? total : null;
}

function readRetryAfterMs(headers, now) {
  const waits = [];
  const retryAfter = String(getHeader(headers, "retry-after") ?? "").trim();
  if (retryAfter) {
    if (/^\d+(?:\.\d+)?$/.test(retryAfter)) waits.push(Number(retryAfter) * 1000);
    else {
      const date = Date.parse(retryAfter);
      if (Number.isFinite(date)) waits.push(date - now);
    }
  }
  for (const name of ["x-ratelimit-reset-requests", "x-ratelimit-reset-tokens"]) {
    const duration = parseResetDuration(getHeader(headers, name));
    if (duration !== null) waits.push(duration);
  }
  const valid = waits.filter(Number.isFinite);
  return valid.length ? Math.max(1000, ...valid) : null;
}

export function parseRetryAfterMs(headers, now = Date.now()) {
  return readRetryAfterMs(headers, now) ?? 60_000;
}

// Groq can provide a reset duration in the error body when reset headers
// are absent. Only consume an explicit retry instruction, never quota counts.
function providerErrorMessage(error) {
  return String(error?.error?.message || error?.message || "");
}

export function providerRetryDelayMs(error, now = Date.now()) {
  const headers = error?.headers || error?.response?.headers;
  const headerDelay = readRetryAfterMs(headers, now);
  if (Number(error?.status) !== 429) return headerDelay ?? 60_000;
  const match = providerErrorMessage(error).match(/\b(?:try again|retry)\s+(?:in|after)\s+((?:\d+(?:\.\d+)?(?:ms|s|m|h|d))+)(?=\s|[.,;!"}]|$)/i);
  const bodyDelay = match ? parseResetDuration(match[1]) : null;
  if (bodyDelay === null) return headerDelay ?? 60_000;
  return Math.max(1000, headerDelay ?? 0, Math.min(bodyDelay, 24 * 60 * 60 * 1000));
}

// A successful request that was already running must not cancel a cooldown
// set by a different concurrent request. Model-specific limits must not
// block unrelated models; unknown/shared limits remain provider-wide.
export function createQuotaCooldown({ now = Date.now } = {}) {
  let globalUntil = 0;
  const modelUntil = new Map();
  return {
    remaining(model) {
      return Math.max(0, Math.max(globalUntil, modelUntil.get(String(model || "")) || 0) - now());
    },
    record(error, model) {
      const status = Number(error?.status);
      if (status !== 429 && status !== 413) return 0;
      const recordedAt = now();
      const delay = status === 413 ? 60_000 : providerRetryDelayMs(error, recordedAt);
      const key = String(model || "");
      const match = providerErrorMessage(error).match(/\b(?:rate limit reached|request too large) for model\s+["'`]?([\w./:-]+?)(?=\.(?:\s|$)|[\s"'\`,;!?)]|$)/i);
      const until = recordedAt + delay;
      if (key && (status === 413 || match?.[1] === key)) {
        modelUntil.set(key, Math.max(modelUntil.get(key) || 0, until));
      } else {
        globalUntil = Math.max(globalUntil, until);
      }
      return delay;
    },
    recordTransient(delay = 60_000) {
      globalUntil = Math.max(globalUntil, now() + delay);
    },
  };
}

// Shared provider pauses are extended, never shortened by an overlapping request.
export function extendProviderCooldown(previousUntil,delayMs,now=Date.now()) {
  if (!Number.isFinite(now)||!Number.isFinite(delayMs)||delayMs<0) return previousUntil;
  return Math.max(Number.isFinite(previousUntil)?previousUntil:0,now+delayMs);
}

/** A truncation retry is useful only when the token budget can increase. */
export function getSenseNovaTokenBudgets(requested) {
  const tokens = Number(requested) || 4096;
  const initial = Math.min(8192, Math.max(4096, tokens));
  const next = Math.min(8192, Math.max(6144, Math.ceil(tokens * 1.25)));
  return { initial, retry: next > initial ? next : null };
}

// A short interactive attempt that actually exhausts its own timeout should
// not be repeated on the same transport immediately. Do not penalize requests
// with longer budgets, real quota cooldowns, or a truncated overall deadline.
export function createShortAttemptBackoff({now=Date.now, cooldownMs=30_000}={}){
  const until=new Map();
  return {
    remaining(provider, attemptMs){
      if(!Number.isFinite(attemptMs)||attemptMs>12_000)return 0;
      const limits=until.get(provider)||new Map();
      let remaining=0; const at=now();
      for(const [cap,end] of limits){
        if(end<=at)limits.delete(cap);
        else if(attemptMs<=cap)remaining=Math.max(remaining,end-at);
      }
      return remaining;
    },
    record(provider,{attemptMs,durationMs,category,chainExpired}){
      if(category!=="timeout"||chainExpired||!Number.isFinite(attemptMs)||attemptMs>12_000||
        attemptMs<1000||!Number.isFinite(durationMs)||durationMs<attemptMs-200)return 0;
      const limits=until.get(provider)||new Map();
      const at=now();
      for(const [cap,end] of limits)if(end<=at)limits.delete(cap);
      limits.set(attemptMs,Math.max(limits.get(attemptMs)||0,at+cooldownMs));
      until.set(provider,limits);
      return cooldownMs;
    }
  };
}
