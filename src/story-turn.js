/**
 * Select a small, scene-relevant subset of characters for an actual reply.
 * The rest of the cast remains part of the world but does not have to speak
 * on every user turn. Planner IDs are treated as untrusted hints and validated
 * against the active cast; malformed plans fall back deterministically.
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

export function selectStoryResponders(groupPlan, characters, userText = "", maxResponders = 3) {
  if (!Array.isArray(characters) || characters.length === 0) return [];
  const limit = Number.isInteger(maxResponders) && maxResponders > 0
    ? Math.min(maxResponders, characters.length)
    : Math.min(3, characters.length);
  const roster = new Map(characters.map((character) => [String(character.id), character]));
  const plan = String(groupPlan || "");
  const firstLine = plan.split(/\\r?\\n/, 1)[0] || "";
  const match = firstLine.match(/^\\s*(?:УЧАСТВУЮТ|ОТВЕЧАЮТ)\\s*:\\s*(.+?)\\s*$/iu);
  if (match && !/^ВСЕ$/iu.test(match[1].trim())) {
    const selected = [...new Set(match[1].split(/[;,\\s]+/).map((id) => id.trim()).filter(Boolean))]
      .filter((id) => roster.has(id))
      .slice(0, limit)
      .map((id) => roster.get(id));
    if (selected.length) return selected;
  }

  const input = String(userText || "").toLocaleLowerCase("ru");
  const directlyAddressed = characters.filter((character) =>
    character.name && input.includes(String(character.name).toLocaleLowerCase("ru"))
  );
  const fallback = [...directlyAddressed, ...characters.filter((character) => !directlyAddressed.includes(character))];
  return fallback.slice(0, limit);
}
