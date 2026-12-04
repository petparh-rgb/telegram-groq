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
const activeDrafts = new Map();
const MAX_ACTIVE_DRAFT_CHARS = 12000;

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

function normalizeDraftSnapshot(draft) {
  if (!draft || typeof draft !== "object" || Array.isArray(draft)) {
    throw new Error("Active Sofia draft must be an object");
  }
  const next = emptyDraft();
  for (const [key] of FIELDS) {
    if (draft[key] !== undefined && typeof draft[key] !== "string") {
      throw new Error("Field " + key + " must be a string");
    }
    next[key] = String(draft[key] || "").trim();
    if (next[key].length > 3500) throw new Error("Field " + key + " is too long");
  }
  return next;
}

export function getSofiaActiveDraft(chatId) {
  const active = activeDrafts.get(String(chatId));
  return active ? { ...active } : null;
}

export function setSofiaActiveDraft(chatId, draft) {
  const key = String(chatId);
  if (draft === null || draft === undefined) {
    activeDrafts.delete(key);
    return null;
  }
  const next = normalizeDraftSnapshot(draft);
  const totalChars = Object.values(next).reduce((sum, value) => sum + value.length, 0);
  if (totalChars > MAX_ACTIVE_DRAFT_CHARS) {
    throw new Error("Active Sofia instructions exceed " + MAX_ACTIVE_DRAFT_CHARS + " characters");
  }
  if (!totalChars) {
    activeDrafts.delete(key);
    return null;
  }
  activeDrafts.set(key, next);
  return { ...next };
}

export function getSofiaActiveDraftContext(chatId, characterName = "София") {
  const normalizedName = String(characterName || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
  if (normalizedName !== "софия") return "";
  const active = getSofiaActiveDraft(chatId);
  if (!active) return "";

  const sections = FIELDS
    .filter(([key]) => active[key])
    .map(([key, label]) => label + ":\n" + active[key]);
  if (!sections.length) return "";

  return [
    "АКТИВНЫЕ ИНСТРУКЦИИ СОФИИ, УТВЕРЖДЁННЫЕ ВЛАДЕЛЬЦЕМ:",
    "Это действующая персональная настройка, а не черновик. Применяй её в каждом ответе, когда соответствующий аспект уместен. Согласуй её с текущей сценой, фактической памятью и актуальными настройками отношений.",
    "Конкретные правила и границы учитывай буквально. Примеры показывают желаемую манеру, но не копируй их дословно и не повторяй механически.",
    "Не выдумывай за Макса слова, мысли, чувства, решения, действия, согласие или реакции. Не нарушай обязательные системные ограничения и не превращай планы, желания или фантазии в свершившиеся факты.",
    ...sections,
  ].join("\n\n");
}

export function getSofiaDraftFields() {
  return FIELDS.map(([key, label]) => ({ key, label }));
}
