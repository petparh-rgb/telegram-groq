export const SHARED_PLAYER_CHAT_IDS = new Set(["965384840", "8881644748"]);
export const CANONICAL_PLAYER_CHAT_ID = "965384840";

export function getWorldChatId(chatId) {
  const value = String(chatId ?? "");
  return SHARED_PLAYER_CHAT_IDS.has(value) ? CANONICAL_PLAYER_CHAT_ID : value;
}

export function getSharedWorldChatFilter(chatId) {
  if (!SHARED_PLAYER_CHAT_IDS.has(String(chatId))) {
    return { chat_id: `eq.${String(chatId)}` };
  }
  return {
    or: `(chat_id.eq.${CANONICAL_PLAYER_CHAT_ID},chat_id.eq.8881644748,chat_id.is.null)`,
  };
}
