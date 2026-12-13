const VALID_REASON_CODES = new Set([
  "PLAYER_AGENCY",
  "CHARACTER_ATTRIBUTION",
  "ROLE_CONFUSION",
  "UNSUPPORTED_ACTION",
  "SCENE_CONSISTENCY",
  "SAFETY",
  "OTHER",
]);

export function parseGroupSceneVerificationResponse(output) {
  const raw = typeof output === "string" ? output : "";
  const normalized = raw
    .trim()
    .replace(/^\uFEFF/, "")
    .replace(/^\x60{3}[a-z0-9_-]*\s*/i, "")
    .replace(/^\*{1,2}([\s\S]*?)\*{1,2}$/, "$1")
    .replace(/^\x60([^\x60]+)\x60$/, "$1")
    .replace(/\s*\x60{3}\s*$/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");

  if (/^ACCEPT[.!]?$/i.test(normalized)) {
    return {
      accepted: true,
      responseFormatValid: true,
      reasonCode: null,
      explanation: "",
    };
  }

  const match = normalized.match(
    /^REJECT\s*:\s*([A-Z_]+)(?:\s*[|—-]\s*(.{1,240}))?$/i
  );
  const reasonCode = match?.[1]?.toUpperCase() || null;
  if (match && VALID_REASON_CODES.has(reasonCode)) {
    return {
      accepted: false,
      responseFormatValid: true,
      reasonCode,
      explanation: String(match[2] || "")
        .replace(/\s{2,}/g, " ")
        .trim()
        .slice(0, 240),
    };
  }

  return {
    accepted: false,
    responseFormatValid: false,
    reasonCode: "UNSPECIFIED",
    explanation: "",
  };
}
