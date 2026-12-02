/**
 * Every character attached to the active story participates in each user turn.
 * The planner may guide each character's contribution, but cannot exclude cast members.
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

export function selectStoryResponders(_groupPlan, characters) {
  if (!Array.isArray(characters) || characters.length === 0) return [];
  return [...characters];
}
