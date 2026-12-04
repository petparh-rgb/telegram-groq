export function createArchivedFactContextLoader({
  db,
  formatStoryTranscript,
  rankRelevantArchivedFacts,
}) {
  if (typeof db !== "function") throw new TypeError("db function is required");
  if (typeof formatStoryTranscript !== "function") throw new TypeError("formatStoryTranscript function is required");
  if (typeof rankRelevantArchivedFacts !== "function") throw new TypeError("rankRelevantArchivedFacts function is required");

  return async function getArchivedFactContext(storyId, characterId, query = "", options = {}) {
    const characterKey = String(characterId || "").trim();
    if (!characterKey) return { context: "", directEvidence: "" };

    const chatId = options.chatId === null || options.chatId === undefined
      ? ""
      : String(options.chatId);
    if (!storyId && !chatId) return { context: "", directEvidence: "" };

    const limit = Math.max(1, Math.min(20, Number(options.limit) || 8));
    const sourceLimit = Math.max(1, Math.min(30, Number(options.sourceLimit) || 12));
    const factRows = await db("story_fact_archive", {
      ...(storyId ? { story_id: `eq.${String(storyId)}` } : { chat_id: `eq.${chatId}` }),
      select: "id,story_id,chat_id,fact,fact_key,source_message_ids,participant_ids,known_by,importance,occurred_at",
      order: "occurred_at.desc",
      limit: "1000",
    });

    const relevantFacts = rankRelevantArchivedFacts(
      factRows,
      characterKey,
      query,
      limit
    );
    if (!relevantFacts.length) return { context: "", directEvidence: "" };

    const context = relevantFacts.map((item) => {
      const occurredAt = item.occurred_at ? String(item.occurred_at).slice(0, 10) : "";
      return `- ${occurredAt ? `[${occurredAt}] ` : ""}${String(item.fact || "").trim()}`;
    }).join("\n").slice(0, 6000);

    const sourceMessageIds = [...new Set(
      relevantFacts.flatMap((item) => Array.isArray(item.source_message_ids) ? item.source_message_ids.map(String) : [])
    )].slice(0, sourceLimit);
    if (!sourceMessageIds.length) return { context, directEvidence: "" };

    const sourceMessages = await db("messages", {
      id: `in.(${sourceMessageIds.join(",")})`,
      ...(storyId ? { story_id: `eq.${String(storyId)}` } : {}),
      select: "id,story_id,role,character_id,content,created_at",
      order: "created_at.asc",
      limit: String(sourceLimit),
    });

    let roster = Array.isArray(options.characters) ? options.characters : [];
    if (!roster.length) {
      const authorIds = [...new Set(
        sourceMessages
          .filter((message) => message.role === "assistant" && message.character_id)
          .map((message) => String(message.character_id))
      )];
      if (authorIds.length) {
        try {
          roster = await db("characters", {
            id: `in.(${authorIds.join(",")})`,
            select: "id,name",
            limit: String(authorIds.length),
          });
        } catch {
          roster = [];
        }
      }
    }
    if (options.characterName && !roster.some((item) => String(item.id) === characterKey)) {
      roster = [...roster, { id: characterKey, name: String(options.characterName) }];
    }

    const allowedAuthors = new Set(
      relevantFacts.flatMap((item) => Array.isArray(item.known_by) ? item.known_by.map(String) : [])
    );
    const visibleSourceMessages = sourceMessages.filter((message) =>
      message.role === "user" || allowedAuthors.has(String(message.character_id || ""))
    );
    const directEvidence = visibleSourceMessages.length
      ? formatStoryTranscript(visibleSourceMessages, roster, "Макс").slice(-6000)
      : "";
    return { context, directEvidence };
  };
}
