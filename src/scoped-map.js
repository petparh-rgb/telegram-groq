export function createScopedMap(resolveScope = (key) => key) {
  if (typeof resolveScope !== "function") {
    throw new TypeError("A scope resolver is required");
  }
  const values = new Map();

  function scopedKey(key) {
    const resolved = resolveScope(key);
    if (resolved === null || resolved === undefined || resolved === "") {
      throw new TypeError("A scoped map key is required");
    }
    return String(resolved);
  }

  return {
    get(key) {
      return values.get(scopedKey(key));
    },
    has(key) {
      return values.has(scopedKey(key));
    },
    set(key, value) {
      values.set(scopedKey(key), value);
      return this;
    },
    delete(key) {
      return values.delete(scopedKey(key));
    },
    clear() {
      values.clear();
    },
    get size() {
      return values.size;
    },
  };
}
