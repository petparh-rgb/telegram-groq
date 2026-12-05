const SAFE_PROVIDER_CODE = /^[A-Za-z0-9_.:-]{1,48}$/;

export function classifyProviderError(error) {
  const message = String(error?.message || "").toLowerCase();
  const status = Number(error?.status ?? error?.response?.status);

  // The provider router wraps exhausted fallback chains in one aggregate error.
  // Preserve the most useful transient category so durable jobs can retry it.
  if (Array.isArray(error?.providerDiagnostics)) {
    const categories = error.providerDiagnostics
      .filter((item) => item && item.outcome !== "not_configured" && item.outcome !== "disabled" && item.outcome !== "skipped")
      .map((item) => String(item.category || ""));
    for (const category of ["rate_limited", "timeout", "network", "upstream_error", "cooldown"]) {
      if (categories.includes(category)) return category;
    }
  }

  if (message.includes("cooldown")) return "cooldown";
  if (error?.code === "CONTENT_FILTERED") return "content_filtered";
  if (typeof error?.code === "string" && /_EMPTY_RESPONSE$/.test(error.code)) return "upstream_error";
  if (status === 401 || status === 403) return "authentication";
  if (status === 408 || status === 504 || error?.name === "TimeoutError" || error?.name === "AbortError"
      || /timed? ?out|timeout|aborted/.test(message)) return "timeout";
  if (status === 413) return "request_too_large";
  if (status === 429) return "rate_limited";
  if (status === 400 || status === 404 || status === 422) return "invalid_request";
  if (status >= 500) return "upstream_error";
  if (/econnreset|econnrefused|enotfound|eai_again|network|fetch failed|socket hang up/.test(message)
      || /^E(?:CONN|HOST|NET|AI)_/.test(String(error?.code || ""))) return "network";
  if (/truncat|incomplete response|invalid json|empty response/.test(message)) return "upstream_error";
  return "provider_error";
}

export function isTransientProviderFailure(error) {
  return ["timeout", "network", "upstream_error"].includes(classifyProviderError(error));
}

export function createProviderDiagnostic(provider, error, options = {}) {
  if (options.skipped) return { provider, outcome: "skipped", category: "skipped", ...(options.skipReason ? { reason: String(options.skipReason).slice(0, 120) } : {}) };
  if (options.disabled) return { provider, outcome: "disabled", category: "disabled" };
  if (!error) return { provider, outcome: "not_configured", category: "not_configured" };
  const statusValue = Number(error?.status ?? error?.response?.status);
  const codeValue = typeof error?.code === "string" && SAFE_PROVIDER_CODE.test(error.code)
    ? error.code
    : undefined;
  const duration = Number(error?.providerDurationMs);
  const retryAfter = Number(error?.retryAfterMs);
  return {
    provider,
    outcome: classifyProviderError(error) === "cooldown" ? "cooldown" : "failed",
    category: classifyProviderError(error),
    ...(Number.isInteger(statusValue) && statusValue > 0 ? { http_status: statusValue } : {}),
    ...(codeValue ? { error_code: codeValue } : {}),
    ...(Number.isFinite(duration) && duration >= 0 ? { duration_ms: Math.round(duration) } : {}),
    ...(Number.isFinite(retryAfter) && retryAfter >= 0 ? { retry_after_ms: Math.round(retryAfter) } : {}),
  };
}

export function formatProviderDiagnostics(items) {
  return items
    .map((item) => {
      if (item.outcome === "skipped") return item.provider + ": пропущен" + (item.reason ? " (" + item.reason + ")" : " для этой задачи");
      if (item.outcome === "disabled") return item.provider + ": отключён настройкой";
      if (item.outcome === "not_configured") return item.provider + ": не настроен";
      const status = item.http_status ? "HTTP " + item.http_status + ", " : "";
      const code = item.error_code ? " (" + item.error_code + ")" : "";
      const duration = Number.isFinite(item.duration_ms) ? ", " + item.duration_ms + " мс" : "";
      return item.provider + ": " + status + item.category + code + duration;
    })
    .join("; ")
    .slice(0, 900);
}
