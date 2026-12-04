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
