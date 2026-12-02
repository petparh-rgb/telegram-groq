/**
 * Every character attached to the active story participates in each user turn.
 * The planner may guide each character's contribution, but cannot exclude cast members.
 */
export function selectStoryResponders(_groupPlan, characters) {
  if (!Array.isArray(characters) || characters.length === 0) return [];
  return [...characters];
}
