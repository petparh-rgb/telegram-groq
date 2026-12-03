export function isStartCommandText(value) {
  if (typeof value !== "string") return false;
  return /^\/start(?:@[a-z0-9_]+)?(?:\s|$)/i.test(value.trim());
}
