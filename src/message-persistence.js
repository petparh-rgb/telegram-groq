function normalizeTelegramMessageId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
}

export function createMessagePersistence(db) {
  if (typeof db !== "function") throw new TypeError("createMessagePersistence requires a database function");

  async function findExistingUserMessage(storyId, telegramMessageId) {
    const rows = await db("messages", {
      story_id: `eq.${String(storyId)}`,
      telegram_message_id: `eq.${telegramMessageId}`,
      select: "*",
      limit: "1",
    });
    return rows[0] || null;
  }

  async function findExistingAssistantReply(storyId, characterId, replyToTelegramMessageId) {
    const rows = await db("messages", {
      story_id: `eq.${String(storyId)}`,
      character_id: `eq.${String(characterId)}`,
      role: "eq.assistant",
      reply_to_telegram_message_id: `eq.${replyToTelegramMessageId}`,
      select: "*",
      limit: "1",
    });
    return rows[0] || null;
  }

  async function saveMessage(storyId, characterId, role, content, options = {}) {
    const telegramMessageId = role === "user"
      ? normalizeTelegramMessageId(options.telegramMessageId)
      : null;
    const replyToTelegramMessageId = role === "assistant"
      ? normalizeTelegramMessageId(options.replyToTelegramMessageId)
      : null;

    if (telegramMessageId) {
      const existing = await findExistingUserMessage(storyId, telegramMessageId);
      if (existing) return existing;
    }
    if (replyToTelegramMessageId && characterId) {
      const existing = await findExistingAssistantReply(storyId, characterId, replyToTelegramMessageId);
      if (existing) return existing;
    }

    const payload = {
      story_id: storyId,
      character_id: characterId,
      role,
      content,
    };
    if (telegramMessageId) payload.telegram_message_id = telegramMessageId;
    if (replyToTelegramMessageId) payload.reply_to_telegram_message_id = replyToTelegramMessageId;

    try {
      const rows = await db("messages", {}, "POST", payload);
      return Array.isArray(rows) ? (rows[0] || null) : (rows || null);
    } catch (error) {
      // The unique indexes are the final concurrency guard if two deliveries
      // race before the per-chat lock is acquired.
      if (telegramMessageId || replyToTelegramMessageId) {
        const existing = telegramMessageId
          ? await findExistingUserMessage(storyId, telegramMessageId)
          : await findExistingAssistantReply(storyId, characterId, replyToTelegramMessageId);
        if (existing) return existing;
      }
      throw error;
    }
  }

  async function getTurnReplies(storyId, telegramMessageId) {
    const id = normalizeTelegramMessageId(telegramMessageId);
    if (!id) return [];
    return db("messages", {
      story_id: `eq.${String(storyId)}`,
      reply_to_telegram_message_id: `eq.${id}`,
      role: "eq.assistant",
      select: "id,character_id,content,delivered_at",
      order: "created_at.asc",
      limit: "50",
    });
  }

  async function setTurnResponders(messageId, characterIds, generationMode) {
    if (!messageId) return false;
    await db("messages", { id: `eq.${String(messageId)}` }, "PATCH", {
      turn_responder_ids: [...new Set((characterIds || []).map((id) => String(id)).filter(Boolean))],
      ...(generationMode ? { turn_generation_mode: String(generationMode) } : {}),
    });
    return true;
  }

  async function markDelivered(messageId) {
    if (!messageId) return false;
    await db("messages", { id: `eq.${String(messageId)}` }, "PATCH", {
      delivered_at: new Date().toISOString(),
    });
    return true;
  }

  async function markProcessed(messageId) {
    if (!messageId) return false;
    await db("messages", { id: `eq.${String(messageId)}` }, "PATCH", {
      processed_at: new Date().toISOString(),
    });
    return true;
  }

  return { saveMessage, getTurnReplies, setTurnResponders, markDelivered, markProcessed };
}
