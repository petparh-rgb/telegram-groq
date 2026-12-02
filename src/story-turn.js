/**
 * Every character attached to the active story participates in each user turn.
 * The planner may guide each character's contribution, but cannot exclude cast members.
 */
export async function mapInBatches(items, batchSize, worker) {\n  if (!Array.isArray(items)) throw new TypeError("items must be an array");\n  if (!Number.isInteger(batchSize) || batchSize < 1) throw new RangeError("batchSize must be a positive integer");\n  if (typeof worker !== "function") throw new TypeError("worker must be a function");\n\n  const results = [];\n  for (let offset = 0; offset < items.length; offset += batchSize) {\n    const batch = items.slice(offset, offset + batchSize);\n    results.push(...await Promise.all(batch.map((item, index) => worker(item, offset + index))));\n  }\n  return results;\n}\n\nexport function selectStoryResponders(_groupPlan, characters) {
  if (!Array.isArray(characters) || characters.length === 0) return [];
  return [...characters];
}
