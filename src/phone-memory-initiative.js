// Optional initiative for everyday conversation, not a new event producer.
// This rule adds no facts, makes no disclosure decision, and changes no memory scope.
export function buildEverydayMemoryInitiative({ memory = "", transcript = [], focusedRetry = false, callContext = "" } = {}) {
  if (typeof memory !== "string" || !memory.trim() || focusedRetry || String(callContext || "").trim()) return "";
  if (!Array.isArray(transcript)) return "";
  const last = transcript.at(-1);
  // Only an open conversational turn or greeting; never derail a specific question.
  if (last && last.speaker_type !== "user") return "";
  const text = String(last?.content || "").trim().toLocaleLowerCase("ru-RU").replaceAll("ё", "е");
  if (last && !/^(?:привет|приветик|как дела|как день|как прошел день|что нового|как ты|как настроение|как работа)[?!.…\s]*$/u.test(text)) return "";
  return [
    "ИНИЦИАТИВА В ОБЫЧНОМ РАЗГОВОРЕ:",
    "После естественного ответа можешь самостоятельно упомянуть одно уместное подтверждённое повседневное событие из собственной памяти: работу, прогулку, покупку, занятие, дружескую беседу или договорённость.",
    "Не раскрывай интимные или чужие приватные события по этой инициативе. Не выдавай план, фантазию, предположение или расписание за состоявшийся факт. Не придумывай обстоятельства.",
    "Сверься с текущими репликами, сохранённой сводкой и предыдущими разговорами: уже рассказанное не поднимай снова без причины.",
    "Если подходящего нового факта нет или он неуместен, просто продолжай беседу. Не навязывай новую тему и не решай за Макса.",
  ].join("\n");
}
