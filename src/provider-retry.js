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

export function parseRetryAfterMs(headers, now = Date.now()) {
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
  return valid.length ? Math.max(1000, ...valid) : 60000;
}
