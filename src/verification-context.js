export const DEFAULT_PROVIDER_CONTEXT_CHARS = 18_000;
export const GENERATION_PROVIDER_CONTEXT_CHARS = 12_500;
export const MAX_DIRECT_VERIFICATION_EVIDENCE_CHARS = 3_000;
export const MAX_CONTEXT_VERIFICATION_HINTS_CHARS = 500;
export const GENERATION_SYSTEM_CONTEXT_CHARS = 8_000;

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
  contextHints = "",
} = {}) {
  const direct = String(directEvidence || "").trim().slice(-MAX_DIRECT_VERIFICATION_EVIDENCE_CHARS);
  const hints = String(contextHints || "").trim().slice(-MAX_CONTEXT_VERIFICATION_HINTS_CHARS);

  return [
    "ПРЯМЫЕ ИСТОЧНИКИ — ЕДИНСТВЕННОЕ ДОКАЗАТЕЛЬСТВО ПРОШЛЫХ СОБЫТИЙ:",
    direct || "Прямых источников не передано.",
    "КОНТЕКСТНЫЕ ПОДСКАЗКИ — НЕ ДОКАЗАТЕЛЬСТВО:",
    hints || "Контекстных подсказок нет.",
  ].join("\n\n");
}
