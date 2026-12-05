export function stripInternalPlannerText(value) {
  return String(value || "")
    .replace(/(^|\\n)[ \\t]*\\*{0,2}ПЛАН ПЕРСОНАЖЕЙ:\\*{0,2}[^\\n]*(?:\\n(?![ \\t]*\\n)[^\\n]*)*/giu, "$1")
    .replace(/\\n{3,}/g, "\\n\\n")
    .trim();
}
