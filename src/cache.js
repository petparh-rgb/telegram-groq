
// Simple in-memory cache for frequent queries
const cache = new Map();
const CACHE_TTL = 60000; // 1 minute

export function getCached(key) {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() - item.time > CACHE_TTL) {
    cache.delete(key);
    return null;
  }
  return item.value;
}

export function setCache(key, value) {
  cache.set(key, { value, time: Date.now() });
  if (cache.size > 100) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
}
