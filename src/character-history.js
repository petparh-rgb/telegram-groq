function normalizeId(value) {
  return value === null || value === undefined ? "" : String(value);
}

function normalizeResponderIds(value) {
  if (Array.isArray(value)) return value.map(normalizeId).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(normalizeId).filter(Boolean);
    } catch {
      return value.split(",").map((item) => item.trim()).filter(Boolean);
    }
  }
  return [];
}

/**
 * Restrict a character's recent transcript to turns they participated in.
 * Legacy turns without responder metadata remain visible only to the character
 * who authored an assistant message in that turn.
 */
export function filterCharacterVisibleHistory(messages, characterId, limit = 30) {
  const characterKey = normalizeId(characterId);
  if (!characterKey) return [];
  const rows = Array.isArray(messages) ? messages : [];
  const visibleTurnIds = new Set();

  for (const message of rows) {
    if (message?.role === "user") {
      const responders = normalizeResponderIds(message.turn_responder_ids);
      if (responders.includes(characterKey) && message.telegram_message_id != null) {
        visibleTurnIds.add(normalizeId(message.telegram_message_id));
      }
    } else if (message?.role === "assistant"
      && normalizeId(message.character_id) === characterKey
      && message.reply_to_telegram_message_id != null) {
      visibleTurnIds.add(normalizeId(message.reply_to_telegram_message_id));
    }
  }

  const visible = rows.filter((message) => {
    if (message?.role === "user") {
      return message.telegram_message_id != null
        && visibleTurnIds.has(normalizeId(message.telegram_message_id));
    }
    if (message?.role !== "assistant") return false;
    if (normalizeId(message.character_id) === characterKey) return true;
    return message.reply_to_telegram_message_id != null
      && visibleTurnIds.has(normalizeId(message.reply_to_telegram_message_id));
  });

  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 30));
  return visible.slice(-safeLimit).map((message) => ({
    role: message.role,
    content: message.content,
    created_at: message.created_at,
    character_id: message.character_id,
  }));
}
