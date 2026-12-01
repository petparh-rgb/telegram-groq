function containsName(text, name) {
  const normalized = String(text || "").toLocaleLowerCase("ru").replace(/ё/g, "е");
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return parts.some((part) => {
    const normalizedPart = part.toLocaleLowerCase("ru").replace(/ё/g, "е");
    const escaped = normalizedPart.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}([^\\p{L}\\p{N}]|$)`, "iu").test(normalized);
  });
}

/**
 * Select only the characters who should speak in response to the current
 * player turn. The planner may nominate IDs in an explicit first-line marker.
 * Directly addressed characters take precedence over the planner.
 */
export function selectStoryResponders(groupPlan, characters, userText, maxSpeakers = 2, playerName = "Макс") {
  if (!Array.isArray(characters) || characters.length === 0) return [];

  const normalizedPlayerName = String(playerName || "").trim().toLocaleLowerCase("ru").replace(/ё/g, "е");
  const directlyAddressed = characters.filter((character) => {
    const normalizedCharacterName = String(character.name || "").trim().toLocaleLowerCase("ru").replace(/ё/g, "е");
    return normalizedCharacterName !== normalizedPlayerName && containsName(userText, character.name);
  });
  if (directlyAddressed.length) return directlyAddressed.slice(0, Math.max(1, maxSpeakers));

  const marker = String(groupPlan || "").match(/^\s*(?:ОТВЕЧАЮТ|SPEAKERS)\s*:\s*(.*?)\s*$/im);
  if (marker) {
    const value = marker[1].trim();
    if (/^(?:NONE|НИКТО|НЕТ)$/i.test(value)) {
      // NONE is an intentional no-reply decision, not a malformed plan.
      return [];
    }
    if (/^(?:ВСЕ|ALL)$/i.test(value)) {
      return characters.slice(0, Math.min(3, characters.length));
    }
    const ids = value.split(/[,;\s]+/).filter(Boolean);
    const selected = ids
      .map((id) => characters.find((character) => String(character.id) === id))
      .filter(Boolean);
    if (selected.length) {
      return [...new Map(selected.map((character) => [String(character.id), character])).values()]
        .slice(0, Math.max(1, maxSpeakers));
    }
  }

  // Safe fallback for older or malformed planner output: one character speaks,
  // never the entire cast. This keeps the turn user-driven and avoids a roll call.
  return characters.slice(0, 1);
}
