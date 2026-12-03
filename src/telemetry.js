import { randomUUID } from "node:crypto";

const apiKey = process.env.POSTHOG_API_KEY;
const host = (process.env.POSTHOG_HOST || "https://eu.i.posthog.com").replace(/\/$/, "");
const distinctId = randomUUID();
const SAFE_VALUE = /^[a-zA-Z0-9_.:-]{1,80}$/;

export function trackTelemetry(event, properties = {}) {
  if (!apiKey || typeof fetch !== "function") return;
  const safeProperties = {};
  for (const [key, value] of Object.entries(properties)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(key)) continue;
    if (typeof value === "string" && SAFE_VALUE.test(value)) safeProperties[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) safeProperties[key] = value;
    else if (typeof value === "boolean") safeProperties[key] = value;
  }

  // Best-effort telemetry: never await network I/O in the story response path.
  void fetch(`${host}/capture/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      event,
      distinct_id: distinctId,
      properties: { ...safeProperties, $process_person_profile: false },
    }),
    signal: AbortSignal.timeout(2500),
  }).catch(() => {});
}
