export function getWorldIdFromStory(story) {
  const worldId = String(story?.world_id || "").trim();
  if (!worldId) {
    throw new Error("Story is missing world_id; apply the continuous-world migration before generating a world turn");
  }
  return worldId;
}

export async function resolveWorldIdForChat(db, chatId, resolveChatScope = (value) => value) {
  if (typeof db !== "function") throw new TypeError("resolveWorldIdForChat requires a database function");
  const ownerChatId = String(resolveChatScope(chatId));
  if (!ownerChatId) throw new Error("Cannot resolve an empty owner chat ID");
  const rows = await db("bot_worlds", {
    owner_chat_id: `eq.${ownerChatId}`,
    select: "id",
    limit: "1",
  });
  const worldId = String(rows[0]?.id || "").trim();
  if (!worldId) throw new Error("No shared world is registered for this owner chat");
  return worldId;
}
