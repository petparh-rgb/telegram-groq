export function getSharedWorldChatId(chatId, { sharedWorldId, allowedUserIds } = {}) {
  if (chatId === null || chatId === undefined || chatId === "") return chatId;
  const id = String(chatId);
  const allowed = allowedUserIds instanceof Set
    ? allowedUserIds
    : new Set(Array.isArray(allowedUserIds) ? allowedUserIds : []);
  if (!allowed.has(Number(id))) return id;
  if (sharedWorldId === null || sharedWorldId === undefined || sharedWorldId === "") {
    throw new TypeError("A shared world ID is required for an authorized chat");
  }
  return String(sharedWorldId);
}

export function normalizeSharedWorldRequest(table, params = {}, body = null, options = {}) {
  // A portrait upload wizard is a per-Telegram-chat interaction, not world state.
  if (String(table || "").replace(/^rpc\//, "") === "bot_pending_portrait_uploads") {
    return { params, body };
  }

  const normalize = (value) => getSharedWorldChatId(value, options);
  const nextParams = { ...params };
  const filter = nextParams.chat_id;
  if (typeof filter === "string") {
    const scalarMatch = filter.match(/^(eq|neq)\.(.+)$/);
    if (scalarMatch) {
      nextParams.chat_id = scalarMatch[1] + "." + normalize(scalarMatch[2]);
    } else {
      const listMatch = filter.match(/^(in|not\.in)\.\((.*)\)$/);
      if (listMatch) {
        const values = listMatch[2].split(",").map((value) => normalize(value.trim())).filter(Boolean);
        nextParams.chat_id = listMatch[1] + ".(" + values.join(",") + ")";
      }
    }
  }

  const normalizeRow = (row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return row;
    const next = { ...row };
    if (next.chat_id !== null && next.chat_id !== undefined) next.chat_id = normalize(next.chat_id);
    if (next.p_chat_id !== null && next.p_chat_id !== undefined) next.p_chat_id = normalize(next.p_chat_id);
    return next;
  };

  const nextBody = Array.isArray(body) ? body.map(normalizeRow) : normalizeRow(body);
  return { params: nextParams, body: nextBody };
}

/** Distinct storage keys for chat-scoped reads only. Never use these keys
 * for per-account local queues, wizards, or authorization checks. */
export function distinctChatStorageKeys(chatIds, options) {
  return [...new Set(chatIds.map(id => getSharedWorldChatId(id, options)))];
}
