function isSharedChatId(value, sharedChatIds) {
  const id = String(value ?? "");
  return sharedChatIds.has(id);
}

function canonicalizeBodyRecord(record, canonicalChatId, sharedChatIds) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return record;
  const next = { ...record };
  if (Object.prototype.hasOwnProperty.call(next, "chat_id")
      && isSharedChatId(next.chat_id, sharedChatIds)) {
    next.chat_id = canonicalChatId;
  }
  if (Object.prototype.hasOwnProperty.call(next, "p_chat_id")
      && isSharedChatId(next.p_chat_id, sharedChatIds)) {
    next.p_chat_id = canonicalChatId;
  }
  return next;
}

/**
 * Treat the owner's two authorized Telegram private chats as one persistent world.
 * Reads include both legacy chat IDs; writes converge on the canonical player ID.
 */
export function getSharedChatCallFilter(chatId, sharedChatIds = []) {
  const shared = [...new Set((sharedChatIds || []).map(String).filter(Boolean))];
  const current = String(chatId ?? "");
  return shared.includes(current)
    ? { chat_id: `in.(${shared.join(",")})` }
    : { chat_id: `eq.${current}` };
}

export function normalizeSharedWorldDbRequest({
  table,
  params = {},
  method = "GET",
  body = null,
  canonicalChatId,
  sharedChatIds = [],
} = {}) {
  const canonical = String(canonicalChatId ?? "");
  const shared = new Set((sharedChatIds || []).map(String).filter(Boolean));
  if (!canonical || !shared.size) return { params: { ...params }, body };

  const nextParams = { ...params };
  // Calls are Telegram-routing records and portrait uploads are per-chat wizards.
  // Keep their writes and operational lookups bound to the originating account.
  const routingScopedTable = ["calls", "bot_pending_portrait_uploads"].includes(String(table));
  const chatFilter = String(nextParams.chat_id || "");
  const match = chatFilter.match(/^eq\.(.+)$/);
  if (!routingScopedTable && match && isSharedChatId(match[1], shared)) {
    if (table === "stories") {
      const ids = [...shared].map((id) => `chat_id.eq.${id}`);
      ids.push("chat_id.is.null");
      nextParams.or = `(${ids.join(",")})`;
      delete nextParams.chat_id;
    } else {
      nextParams.chat_id = `in.(${[...shared].join(",")})`;
    }
  }

  if (["bot_chat_state", "chat_relationship_settings"].includes(String(table))
      && !nextParams.order) {
    nextParams.order = "updated_at.desc";
  }

  let nextBody = body;
  if (!routingScopedTable) {
    if (Array.isArray(body)) {
      nextBody = body.map((record) => canonicalizeBodyRecord(record, canonical, shared));
    } else {
      nextBody = canonicalizeBodyRecord(body, canonical, shared);
    }
  }

  return { params: nextParams, body: nextBody };
}
