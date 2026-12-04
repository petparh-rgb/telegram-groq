import { createHash } from "node:crypto";

export function buildStoryFactWorldEventRows(facts, { worldId, storyId } = {}) {
  const resolvedWorldId = String(worldId || "").trim();
  const resolvedStoryId = String(storyId || "").trim();
  if (!resolvedWorldId || !resolvedStoryId || !Array.isArray(facts)) return [];

  return facts.flatMap((fact) => {
    const factKey = String(fact?.fact_key || "").trim();
    const description = String(fact?.fact || "").trim();
    const occurredAt = fact?.occurred_at;
    if (!factKey || !description || !occurredAt) return [];

    const digest = createHash("md5").update(factKey).digest("hex");
    return [{
      world_id: resolvedWorldId,
      source_story_id: resolvedStoryId,
      event_key: `story_fact:${resolvedStoryId}:${digest}`,
      event_type: "story_fact",
      occurred_at: occurredAt,
      description,
      participant_ids: Array.isArray(fact.participant_ids)
        ? fact.participant_ids.map(String)
        : [],
      known_by: Array.isArray(fact.known_by)
        ? fact.known_by.map(String)
        : [],
      importance: Number.isFinite(Number(fact.importance))
        ? Number(fact.importance)
        : 2,
    }];
  });
}
