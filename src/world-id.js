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
