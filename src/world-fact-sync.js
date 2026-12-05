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
    const participantIds = [...new Set(
      (Array.isArray(fact.participant_ids) ? fact.participant_ids : []).map(String).filter(Boolean)
    )];
    // Story facts are directly known only to their recorded participants.
    // A later disclosure is stored as its own world event, never by widening
    // the source fact's knowledge grant.
    const participantSet = new Set(participantIds);
    const knownBy = [...new Set(
      (Array.isArray(fact.known_by) ? fact.known_by : [])
        .map(String)
        .filter((id) => participantSet.has(id))
    )];
    return [{
      world_id: resolvedWorldId,
      source_story_id: resolvedStoryId,
      event_key: `story_fact:${resolvedStoryId}:${digest}`,
      event_type: "story_fact",
      occurred_at: occurredAt,
      description,
      participant_ids: participantIds,
      known_by: knownBy,
      importance: Number.isFinite(Number(fact.importance))
        ? Number(fact.importance)
        : 2,
    }];
  });
}
