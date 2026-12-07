export function getWorldIdFromStory(story) {
  const worldId = String(story?.world_id || "").trim();
  if (!worldId) {
    throw new Error("Story is missing world_id; apply the continuous-world migration before generating a world turn");
  }
  return worldId;
}

export async function resolveWorldIdForChat(db, chatId) {
  if (typeof db !== "function") throw new TypeError("resolveWorldIdForChat requires a database function");
  const telegramUserId = Number(chatId);
  if (!Number.isSafeInteger(telegramUserId) || telegramUserId <= 0) {
    throw new Error("Cannot resolve a world for a non-private Telegram user ID");
  }
  const rows = await db("bot_world_accounts", {
    telegram_user_id: `eq.${telegramUserId}`,
    select: "world_id",
    limit: "1",
  });
  const worldId = String(rows[0]?.world_id || "").trim();
  if (!worldId) throw new Error("No shared world is registered for this Telegram account");
  return worldId;
}

export async function resolveAllowedWorldAccounts(db, worldId, userId, allowedUsers) {
  const rows = await db("bot_world_accounts", {
    world_id: "eq." + worldId,
    select: "world_id,telegram_user_id",
    limit: "101",
  });
  if (!Array.isArray(rows) || rows.length > 100 || rows.some(row => row?.world_id !== worldId)) {
    throw new Error("Unconfirmed operator account scope");
  }
  const ids = [...new Set(rows.map(row => Number(row.telegram_user_id))
    .filter(id => Number.isSafeInteger(id) && id > 0 && allowedUsers.has(id)))];
  if (!ids.includes(Number(userId))) throw new Error("Operator account not registered in world");
  return ids;
}
