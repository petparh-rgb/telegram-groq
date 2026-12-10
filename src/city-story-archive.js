// NPC opening rows are written only after the null active slot is locked by
// city_record_npc_opening. Any activation/close updates that slot in Postgres.
// An earlier row is a transcript, never a way to reopen a finished scene.
export function isFreshNpcOpening(state, opening, now) {
  if (!state || state.active_story_id !== null || !Number.isFinite(now)) return false;
  const clearedAt = Date.parse(state.updated_at);
  const createdAt = Date.parse(opening?.created_at);
  return Number.isFinite(clearedAt) && createdAt > clearedAt &&
    now >= createdAt && now - createdAt <= 5 * 60_000;
}
