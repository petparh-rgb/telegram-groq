function normalizeTelegramMessageId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
}

function normalizeTelegramChatId(value) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  return String(value);
}

export function createMessagePersistence(db) {
  if (typeof db !== "function") throw new TypeError("createMessagePersistence requires a database function");

  async function findExistingUserMessage(storyId, telegramChatId, telegramMessageId) {
    const rows = await db("messages", {
      story_id: `eq.${String(storyId)}`,
      telegram_chat_id: `eq.${telegramChatId}`,
      telegram_message_id: `eq.${telegramMessageId}`,
      select: "*",
      limit: "1",
    });
    return rows[0] || null;
  }

  async function findExistingAssistantReply(storyId, characterId, replyToTelegramChatId, replyToTelegramMessageId) {
    const rows = await db("messages", {
      story_id: `eq.${String(storyId)}`,
      character_id: `eq.${String(characterId)}`,
      role: "eq.assistant",
      reply_to_telegram_chat_id: `eq.${replyToTelegramChatId}`,
      reply_to_telegram_message_id: `eq.${replyToTelegramMessageId}`,
      select: "*",
      limit: "1",
    });
    return rows[0] || null;
  }

  async function getPendingMiniTurn(storyId){
    const rows=await db("messages",{story_id:"eq."+String(storyId),mini_story_turn:"eq.true",processed_at:"is.null",role:"eq.user",select:"*",limit:"2"});
    if(!Array.isArray(rows)||rows.length>1)throw new Error("Unconfirmed Mini App pending turn");
    return rows[0]||null;
  }
  async function getMiniTurnReplies(storyId,turnId){
    if(!/^\d+$/.test(String(turnId)))throw new Error("Invalid Mini App turn ID");
    const rows=await db("messages",{story_id:"eq."+String(storyId),mini_reply_to_turn_id:"eq."+String(turnId),role:"eq.assistant",select:"id,character_id,content,delivered_at",order:"created_at.asc,id.asc",limit:"50"});
    if(!Array.isArray(rows))throw new Error("Unconfirmed Mini App reply lookup");
    return rows;
  }
  async function saveMessage(storyId, characterId, role, content, options = {}) {
    const miniTurn=role==="user"&&options.miniStoryTurn===true;
    const miniParent=role==="assistant"&&options.miniReplyToTurnId!=null?String(options.miniReplyToTurnId):null;
    const findMiniReply=async()=>miniParent?(await getMiniTurnReplies(storyId,miniParent)).find(row=>String(row.character_id)===String(characterId))||null:null;
    if(miniTurn){
      const pending=await getPendingMiniTurn(storyId);
      if(pending)throw new Error("Previous Mini App turn remains pending");
    }
    if(miniParent){
      const existing=await findMiniReply();
      if(existing)return existing;
    }
    const telegramMessageId = role === "user"
      ? normalizeTelegramMessageId(options.telegramMessageId)
      : null;
    const telegramChatId = role === "user"
      ? normalizeTelegramChatId(options.telegramChatId)
      : null;
    const replyToTelegramMessageId = role === "assistant"
      ? normalizeTelegramMessageId(options.replyToTelegramMessageId)
      : null;
    const replyToTelegramChatId = role === "assistant"
      ? normalizeTelegramChatId(options.replyToTelegramChatId)
      : null;

    if (telegramMessageId && telegramChatId) {
      const existing = await findExistingUserMessage(storyId, telegramChatId, telegramMessageId);
      if (existing) return existing;
    }
    if (replyToTelegramMessageId && replyToTelegramChatId && characterId) {
      const existing = await findExistingAssistantReply(
        storyId,
        characterId,
        replyToTelegramChatId,
        replyToTelegramMessageId
      );
      if (existing) return existing;
    }

    const payload = {
      story_id: storyId,
      character_id: characterId,
      role,
      content,
      ...(miniTurn?{mini_story_turn:true}:{}),
      ...(miniParent?{mini_reply_to_turn_id:miniParent}:{}),
    };
    if (telegramMessageId && telegramChatId) {
      payload.telegram_chat_id = telegramChatId;
      payload.telegram_message_id = telegramMessageId;
    }
    if (replyToTelegramMessageId && replyToTelegramChatId) {
      payload.reply_to_telegram_chat_id = replyToTelegramChatId;
      payload.reply_to_telegram_message_id = replyToTelegramMessageId;
    }

    try {
      const rows = await db("messages", {}, "POST", payload);
      return Array.isArray(rows) ? (rows[0] || null) : (rows || null);
    } catch (error) {
      if(miniParent){
        const existing=await findMiniReply();
        if(existing)return existing;
      }
      // The unique indexes are the final concurrency guard if two deliveries
      // race before the per-chat lock is acquired.
      if (telegramMessageId && telegramChatId) {
        const existing = await findExistingUserMessage(storyId, telegramChatId, telegramMessageId);
        if (existing) return existing;
      }
      if (replyToTelegramMessageId && replyToTelegramChatId && characterId) {
        const existing = await findExistingAssistantReply(
          storyId,
          characterId,
          replyToTelegramChatId,
          replyToTelegramMessageId
        );
        if (existing) return existing;
      }
      throw error;
    }
  }

  async function getLatestStoryTurn(storyId) {
    const rows = await db("messages", {
      story_id: "eq." + String(storyId),
      role: "eq.user",
      or: "(mini_story_turn.eq.true,telegram_message_id.not.is.null)",
      order: "created_at.desc,id.desc",
      limit: "1",
    });
    if (!Array.isArray(rows)) throw new Error("Story recovery lookup not confirmed");
    return rows[0] ?? null;
  }

  async function getTurnReplies(storyId, telegramChatId, telegramMessageId) {
    const chatId = normalizeTelegramChatId(telegramChatId);
    const id = normalizeTelegramMessageId(telegramMessageId);
    if (!chatId || !id) return [];
    return db("messages", {
      story_id: `eq.${String(storyId)}`,
      reply_to_telegram_chat_id: `eq.${chatId}`,
      reply_to_telegram_message_id: `eq.${id}`,
      role: "eq.assistant",
      select: "id,character_id,content,delivered_at",
      order: "created_at.asc",
      limit: "50",
    });
  }

  async function setTurnResponders(messageId, characterIds, generationMode) {
    if (!messageId) return false;
    const rows = await db("messages", { id: `eq.${String(messageId)}` }, "PATCH", {
      turn_responder_ids: [...new Set((characterIds || []).map((id) => String(id)).filter(Boolean))],
      ...(generationMode ? { turn_generation_mode: String(generationMode) } : {}),
    });
    if (!Array.isArray(rows) || !rows.length) {
      throw new Error("Turn responder metadata update was not confirmed");
    }
    return true;
  }

  async function markDelivered(messageId) {
    if (!messageId) return false;
    const rows = await db("messages", { id: `eq.${String(messageId)}` }, "PATCH", {
      delivered_at: new Date().toISOString(),
    });
    if (!Array.isArray(rows) || !rows.length) {
      throw new Error("Message delivery marker was not confirmed");
    }
    return true;
  }

  async function markProcessed(messageId) {
    if (!messageId) return false;
    const rows = await db("messages", { id: `eq.${String(messageId)}` }, "PATCH", {
      processed_at: new Date().toISOString(),
    });
    if (!Array.isArray(rows) || !rows.length) {
      throw new Error("Message processed marker was not confirmed");
    }
    return true;
  }

  return { saveMessage, getLatestStoryTurn, getTurnReplies, getPendingMiniTurn, getMiniTurnReplies, setTurnResponders, markDelivered, markProcessed };
}
