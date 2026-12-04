export function buildRelationshipLockKey(scope, identifiers = []) {
  const normalizedScope = String(scope || "").trim();
  const ids = [...new Set(
    (Array.isArray(identifiers) ? identifiers : [])
      .map((value) => String(value ?? "").trim())
      .filter(Boolean)
  )].sort();

  if (!normalizedScope || !/^[a-z][a-z0-9_-]*$/i.test(normalizedScope)) {
    throw new TypeError("A valid relationship lock scope is required");
  }
  if (!ids.length) {
    throw new TypeError("At least one relationship lock identifier is required");
  }

  return `relationship:${normalizedScope}:${ids.join(":")}`;
}

export function withRelationshipLock(withChatLock, scope, identifiers, task) {
  if (typeof withChatLock !== "function") {
    throw new TypeError("withRelationshipLock requires a distributed lock function");
  }
  if (typeof task !== "function") {
    throw new TypeError("withRelationshipLock requires a task");
  }
  return withChatLock(buildRelationshipLockKey(scope, identifiers), task);
}
