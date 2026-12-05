export function isStartCommandText(value) {
  if (typeof value !== "string") return false;
  return /^\/start(?:@[a-z0-9_]+)?(?:\s|$)/i.test(value.trim());
}


export function isMemoryBackfillCommandText(value) {
  if (typeof value !== "string") return false;
  return /^\/memory_backfill(?:@[a-z0-9_]+)?(?:\\s|$)/i.test(value.trim());
}
