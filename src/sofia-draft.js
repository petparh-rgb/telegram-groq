const FIELDS = Object.freeze([
  ["vocabulary", "Словарь мата и выражений"],
  ["max_role", "Роль Макса"],
  ["max_not_role", "Кем Макс не является"],
  ["personality", "Характер Софии"],
  ["speech_style", "Манера речи Софии"],
  ["relationship_rules", "Отношения и динамика"],
  ["boundaries", "Границы и запреты"],
  ["examples", "Примеры желаемых реплик"],
  ["additional", "Дополнительные установки"],
]);

const drafts = new Map();

function emptyDraft() {
  return Object.fromEntries(FIELDS.map(([key]) => [key, ""]));
}

export function getSofiaDraft(chatId) {
  return { ...emptyDraft(), ...(drafts.get(String(chatId)) || {}) };
}

export function setSofiaDraftField(chatId, field, value) {
  if (!FIELDS.some(([key]) => key === field)) throw new Error("Unknown Sofia draft field");
  const current = getSofiaDraft(chatId);
  if (typeof value !== "string") throw new Error("Draft field must be a string");
  if (value.length > 3500) throw new Error("Draft field is too long");
  current[field] = value.trim();
  drafts.set(String(chatId), current);
  return current;
}

export function importSofiaDraft(chatId, raw) {
  const parsed = JSON.parse(String(raw || ""));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Draft must be a JSON object");
  }
  const next = emptyDraft();
  for (const [key] of FIELDS) {
    if (parsed[key] !== undefined && typeof parsed[key] !== "string") {
      throw new Error(`Field ${key} must be a string`);
    }
    next[key] = String(parsed[key] || "").trim();
    if (next[key].length > 3500) throw new Error(`Field ${key} is too long`);
  }
  drafts.set(String(chatId), next);
  return next;
}

export function exportSofiaDraft(chatId) {
  return JSON.stringify(getSofiaDraft(chatId), null, 2);
}

export function getSofiaDraftFields() {
  return FIELDS.map(([key, label]) => ({ key, label }));
}
