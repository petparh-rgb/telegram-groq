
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

// Response cache for AI answers
const responseCache = new Map();
const RESPONSE_TTL = 300000; // 5 minutes

export function getCachedResponse(key) {
  const item = responseCache.get(key);
  if (!item) return null;
  if (Date.now() - item.time > RESPONSE_TTL) {
    responseCache.delete(key);
    return null;
  }
  return item.value;
}

export function setCachedResponse(key, value) {
  responseCache.set(key, { value, time: Date.now() });
  if (responseCache.size > 50) {
    const oldest = responseCache.keys().next().value;
    responseCache.delete(oldest);
  }
}
