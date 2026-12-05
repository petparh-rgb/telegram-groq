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

export function selectStoryResponders(
  groupPlan,
  characters,
  userText = "",
  maxResponders = 3,
  rotationSeed = null
) {
  if (!Array.isArray(characters) || characters.length === 0) return [];
  const limit = Number.isInteger(maxResponders) && maxResponders > 0
    ? Math.min(maxResponders, characters.length)
    : Math.min(3, characters.length);
  // A small group is the active cast by definition: do not let the planner
  // silently reduce a three-person scene to a solo reply. Max is not in this
  // array because the human player is never an AI responder.
  if (characters.length <= limit) return [...characters];

  const roster = new Map(characters.map((character) => [String(character.id), character]));
  const input = String(userText || "").toLocaleLowerCase("ru");
  const directlyAddressed = characters.filter((character) =>
    character.name && input.includes(String(character.name).toLocaleLowerCase("ru"))
  );
  const seed = rotationSeed === null || rotationSeed === undefined
    ? input
    : String(rotationSeed);
  let hash = 0;
  for (const char of seed) hash = (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0;
  const offset = characters.length ? hash % characters.length : 0;
  const rotated = characters.map((_, index) => characters[(offset + index) % characters.length]);
  const plan = String(groupPlan || "");
  const firstLine = plan.split(/\r?\n/, 1)[0] || "";
  const match = firstLine.match(/^\s*(?:УЧАСТВУЮТ|ОТВЕЧАЮТ)\s*:\s*(.+?)\s*$/iu);
  if (match && !/^ВСЕ$/iu.test(match[1].trim())) {
    const selected = [...new Set(match[1].split(/[;,\s]+/).map((id) => id.trim()).filter(Boolean))]
      .filter((id) => roster.has(id))
      .slice(0, limit)
      .map((id) => roster.get(id));
    if (selected.length) {
      const priority = [...new Set([...directlyAddressed, ...selected])];
      // Reserve one slot for an independent participant in larger scenes,
      // but never displace a direct addressee or the sole planned responder.
      if (rotationSeed != null && limit >= 3 && priority.length >= limit && directlyAddressed.length < limit - 1) {
        const fixed = priority.slice(0, limit - 1);
        const initiative = rotated.find(character => !fixed.includes(character));
        if (initiative) return [...fixed, initiative];
      }
      return priority.slice(0, limit);
    }
  }

  const fallback = [
    ...directlyAddressed,
    ...rotated.filter((character) => !directlyAddressed.includes(character)),
  ];
  return fallback.slice(0, limit);
}
