export const RELATIONSHIP_METRICS = Object.freeze({
  trust: "Доверие",
  affection: "Симпатия",
  tension: "Напряжение",
  sexual_attraction: "Влечение",
});

export function parseRelationshipMetricInput(value) {
  const raw = String(value ?? "").trim().toLocaleLowerCase("ru-RU");
  if (["авто", "автоматически", "—", "-", "reset"].includes(raw)) {
    return { mode: "automatic" };
  }
  if (!/^\d{1,3}$/.test(raw)) return null;
  const number = Number(raw);
  if (!Number.isInteger(number) || number < 0 || number > 100) return null;
  return { mode: "manual", value: number };
}

export function buildRelationshipMetricPatch(field, parsed) {
  if (!Object.hasOwn(RELATIONSHIP_METRICS, field) || !parsed) return null;
  if (parsed.mode === "automatic") {
    return { [field + "_manual"]: false };
  }
  if (parsed.mode !== "manual" || !Number.isInteger(parsed.value)
    || parsed.value < 0 || parsed.value > 100) return null;
  return { [field]: parsed.value, [field + "_manual"]: true };
}


export function buildInitialRelationshipChange(change, updatedAt = new Date().toISOString()) {
  if (!change?.character_id || !change?.target_character_id
    || String(change.character_id) === String(change.target_character_id)) return null;
  const defaults = { trust: 50, affection: 0, tension: 0, sexual_attraction: 0 };
  const row = {
    character_id: String(change.character_id),
    target_character_id: String(change.target_character_id),
    updated_at: updatedAt,
    history: String(change.history || "").trim().slice(0, 250),
  };
  for (const field of Object.keys(defaults)) {
    const delta = Math.max(-5, Math.min(5, Number(change[field]) || 0));
    row[field] = Math.max(0, Math.min(100, defaults[field] + delta));
  }
  return row;
}
