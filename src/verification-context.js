export const DEFAULT_PROVIDER_CONTEXT_CHARS = 18_000;
export const GENERATION_PROVIDER_CONTEXT_CHARS = 12_500;
export const MAX_DIRECT_VERIFICATION_EVIDENCE_CHARS = 3_000;
export const MAX_CONTEXT_VERIFICATION_HINTS_CHARS = 500;
export const GENERATION_SYSTEM_CONTEXT_CHARS = 9_500;

export function getProviderContextLimit(model) {
  return String(model || "").toLowerCase().startsWith("qwen/")
    ? GENERATION_PROVIDER_CONTEXT_CHARS
    : DEFAULT_PROVIDER_CONTEXT_CHARS;
}

export function getProviderSystemContextLimit(model) {
  return String(model || "").toLowerCase().startsWith("qwen/")
    ? GENERATION_SYSTEM_CONTEXT_CHARS
    : null;
}

export function formatCharacterVerificationEvidence({
  directEvidence = "",
  archivedEvidence = "",
  phoneEvidence = "",
  contextHints = "",
} = {}) {
  const past = String(archivedEvidence || "").trim();
  const calls = String(phoneEvidence || "").trim();
  const current = String(directEvidence || "").trim();
  // Reserve past sources before clipping the much longer current transcript.
  // Keep the highest ranked archive excerpt at the start; keep newest turns at the end.
  const sections = [];
  if (past) sections.push("ПРОШЛЫЕ ИСТОРИИ:\n" + past.slice(0, 1_450));
  if (calls) sections.push("ПРЕДЫДУЩИЕ ЗВОНКИ:\n" + calls.slice(-450));
  const remaining = MAX_DIRECT_VERIFICATION_EVIDENCE_CHARS - sections.join("\n\n").length - (sections.length ? 2 : 0);
  if (current && remaining > 0) sections.push(current.slice(-remaining));
  const direct = sections.join("\n\n");
  const hints = String(contextHints || "").trim().slice(-MAX_CONTEXT_VERIFICATION_HINTS_CHARS);

  return [
    "ПРЯМЫЕ ИСТОЧНИКИ — ЕДИНСТВЕННОЕ ДОКАЗАТЕЛЬСТВО ПРОШЛЫХ СОБЫТИЙ:",
    direct || "Прямых источников не передано.",
    "КОНТЕКСТНЫЕ ПОДСКАЗКИ — НЕ ДОКАЗАТЕЛЬСТВО:",
    hints || "Контекстных подсказок нет.",
  ].join("\n\n");
}
