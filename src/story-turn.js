/**
 * Individual mode lets the scene planner select a small, relevant subset.
 * An empty plan is reserved for explicit unified-group mode, where all cast members respond.
 */
export async function mapInBatches(items, batchSize, worker) {
  if (!Array.isArray(items)) throw new TypeError("items must be an array");
  if (!Number.isInteger(batchSize) || batchSize < 1) throw new RangeError("batchSize must be a positive integer");
  if (typeof worker !== "function") throw new TypeError("worker must be a function");

  const results = [];
  for (let offset = 0; offset < items.length; offset += batchSize) {
    const batch = items.slice(offset, offset + batchSize);
    results.push(...await Promise.all(batch.map((item, index) => worker(item, offset + index))));
  }
  return results;
}

export const MAX_INDIVIDUAL_TURN_RESPONDERS = 3;

export function selectStoryResponders(groupPlan, characters, userText = "") {
  if (!Array.isArray(characters) || characters.length === 0) return [];

  // Unified group mode deliberately supplies an empty plan and includes the full cast.
  if (!String(groupPlan || "").trim()) return [...characters];

  const plan = String(groupPlan);
  const responderLine = plan.match(/(?:ОТВЕЧАЮТ\\s+СЕЙЧАС|RESPONDERS)\\s*:\\s*([^\\r\\n]+)/iu);
  if (responderLine) {
    const ids = new Set((responderLine[1].match(/[A-Za-z0-9_-]+/g) || []).map(String));
    const selected = characters.filter((character) => ids.has(String(character.id)));
    if (selected.length) return selected.slice(0, MAX_INDIVIDUAL_TURN_RESPONDERS);
  }

  // A malformed/empty planner response should still favor explicitly addressed characters.
  const text = String(userText || "").toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
  const mentioned = characters.filter((character) => {
    const name = String(character.name || "").toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
    return name.length >= 2 && text.includes(name);
  });
  return (mentioned.length ? mentioned : characters)
    .slice(0, MAX_INDIVIDUAL_TURN_RESPONDERS);
}
