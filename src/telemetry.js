import { randomUUID } from "node:crypto";
import { PostHog } from "posthog-node";

const apiKey = process.env.POSTHOG_API_KEY;
const host = process.env.POSTHOG_HOST || "https://eu.i.posthog.com";
const distinctId = randomUUID();

let client = null;
if (apiKey) {
  client = new PostHog(apiKey, {
    host,
    personProfiles: "identified_only",
    enableExceptionAutocapture: false,
  });
} else if (process.env.NODE_ENV !== "production") {
  console.warn("POSTHOG_API_KEY variable required by PostHog is missing, this causes events to be silently missed. This error stops appearing once POSTHOG_API_KEY is configured");
}

const SAFE_VALUE = /^[a-zA-Z0-9_.:-]{1,80}$/;

export function trackTelemetry(event, properties = {}) {
  if (!client) return;
  const safeProperties = {};
  for (const [key, value] of Object.entries(properties)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(key)) continue;
    if (typeof value === "string" && SAFE_VALUE.test(value)) safeProperties[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) safeProperties[key] = value;
    else if (typeof value === "boolean") safeProperties[key] = value;
  }
  try {
    client.capture({
      distinctId,
      event,
      properties: { ...safeProperties, $process_person_profile: false },
    });
  } catch {
    // Telemetry must never affect bot operation.
  }
}

export async function shutdownTelemetry() {
  if (!client) return;
  try {
    await Promise.race([
      client.shutdown(),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    // Shutdown is best-effort; do not block process termination.
  }
}
