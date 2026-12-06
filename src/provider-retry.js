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

// Groq can provide a reset duration in the error body when reset headers
// are absent. Only consume an explicit retry instruction, never quota counts.
export function providerRetryDelayMs(error, now=Date.now()){
  const headers=error?.headers||error?.response?.headers;
  const headerDelay=parseRetryAfterMs(headers,now);
  if(Number(error?.status)!==429)return headerDelay;
  const message=String(error?.error?.message||error?.message||"");
  const match=message.match(/\b(?:try again|retry)\s+(?:in|after)\s+((?:\d+(?:\.\d+)?(?:ms|s|m|h|d))+)(?=\s|[.,;!"}]|$)/i);
  const bodyDelay=match?parseResetDuration(match[1]):null;
  return Math.max(headerDelay,bodyDelay===null?0:Math.min(bodyDelay,24*60*60*1000));
}

// A successful request that was already running must not cancel a cooldown
// set by a different concurrent request. Model-specific limits must not
// block unrelated models; unknown/shared limits remain provider-wide.
export function createQuotaCooldown({now=Date.now}={}){
  let globalUntil=0;
  const modelUntil=new Map();
  return {
    remaining(model){
      return Math.max(0,globalUntil-now(),(modelUntil.get(String(model||""))||0)-now());
    },
    record(error,model){
      const status=Number(error?.status);
      if(status!==429&&status!==413)return 0;
      const delay=status===413?60000:providerRetryDelayMs(error,now());
      const key=String(model||"");
      const message=String(error?.error?.message||error?.message||"");
      const modelSpecific=status===413||(key&&/rate limit reached for model\s+/i.test(message)&&message.includes(key));
      const until=now()+delay;
      if(modelSpecific&&key)modelUntil.set(key,Math.max(modelUntil.get(key)||0,until));
      else globalUntil=Math.max(globalUntil,until);
      return delay;
    },
    recordTransient(delay=60000){
      globalUntil=Math.max(globalUntil,now()+delay);
    },
  };
}
