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
    // Query the active story and all previous stories in this authorized chat.
    // Previously, storyId took precedence and silently hid every older plot.
    const archiveQueries = [];
    if (chatId) {
      archiveQueries.push(db("story_fact_archive", {
        chat_id: `eq.${chatId}`,
        select: "id,story_id,chat_id,fact,fact_key,source_message_ids,participant_ids,known_by,importance,occurred_at",
        order: "occurred_at.desc",
        limit: "1000",
      }));
    }
    if (storyId) {
      archiveQueries.push(db("story_fact_archive", {
        story_id: `eq.${String(storyId)}`,
        select: "id,story_id,chat_id,fact,fact_key,source_message_ids,participant_ids,known_by,importance,occurred_at",
        order: "occurred_at.desc",
        limit: "1000",
      }));
    }
    const archivePages = await Promise.all(archiveQueries);
    const factById = new Map();
    for (const row of archivePages.flat()) {
      const key = String(row.id || `${row.story_id || ""}:${row.fact_key || row.fact || ""}`);
      if (!factById.has(key)) factById.set(key, row);
    }
    const factRows = [...factById.values()];
    let relevantFacts = rankRelevantArchivedFacts(factRows, characterKey, query, limit);
    // Keep a small autobiographical baseline when current wording does not
    // share literal tokens with older facts. Knowledge boundaries remain strict.
    if (!relevantFacts.length && options.includeBaselineMemories) {
      relevantFacts = rankRelevantArchivedFacts(factRows, characterKey, "", Math.min(4, limit));
    }
    if (!relevantFacts.length) return { context: "", directEvidence: "" };

    const sourceMessageIds = [...new Set(
      relevantFacts.flatMap((item) => Array.isArray(item.source_message_ids) ? item.source_message_ids.map(String) : [])
    )].slice(0, sourceLimit);
    if (!sourceMessageIds.length) {
      const context = relevantFacts.map((item) => {
        const occurredAt = item.occurred_at ? String(item.occurred_at).slice(0, 10) : "";
        return "- " + (occurredAt ? "[" + occurredAt + "] " : "") + String(item.fact || "").trim();
      }).join("\n").slice(0, 9000);
      return { context, directEvidence: "" };
    }

    // Message IDs are globally unique, so evidence for a recalled fact may
    // belong to an older story. Never filter it back to the active story.
    const sourceMessages = await db("messages", {
      id: `in.(${sourceMessageIds.join(",")})`,
      select: "id,story_id,role,character_id,content,created_at",
      order: "created_at.asc",
      limit: String(sourceLimit),
    });

    // Treat stored known_by as a claim, not proof. A character may recall an
    // archived fact only when at least one cited source is their own saved
    // assistant message. This fails closed for legacy rows with over-broad
    // grants and prevents a bad archive record from exposing another cast
    // member's private event.
    const authoredSourceIds = new Set(sourceMessages
      .filter((message) => message.role === "assistant"
        && String(message.character_id || "") === characterKey)
      .map((message) => String(message.id)));
    relevantFacts = relevantFacts.filter((item) =>
      Array.isArray(item.known_by)
      && item.known_by.map(String).includes(characterKey)
      && Array.isArray(item.source_message_ids)
      && item.source_message_ids.some((id) => authoredSourceIds.has(String(id)))
    );
    if (!relevantFacts.length) return { context: "", directEvidence: "" };

    let roster = Array.isArray(options.characters) ? [...options.characters] : [];
    const authorIds = [...new Set(
      sourceMessages
        .filter((message) => message.role === "assistant" && message.character_id)
        .map((message) => String(message.character_id))
    )];
    const missingAuthorIds = authorIds.filter((id) =>
      !roster.some((item) => String(item.id) === id)
    );
    if (missingAuthorIds.length) {
      try {
        const authors = await db("characters", {
          id: `in.(${missingAuthorIds.join(",")})`,
          select: "id,name",
          limit: String(missingAuthorIds.length),
        });
        roster = [...roster, ...authors];
      } catch {
        // Preserve the supplied roster; unknown authors remain explicitly labeled.
      }
    }
    if (options.characterName && !roster.some((item) => String(item.id) === characterKey)) {
      roster = [...roster, { id: characterKey, name: String(options.characterName) }];
    }

    const storyIds = [...new Set(relevantFacts.map((item) => String(item.story_id || "")).filter(Boolean))];
    let storyTitles = [];
    if (storyIds.length) {
      try {
        storyTitles = await db("stories", {
          id: `in.(${storyIds.join(",")})`,
          select: "id,title",
          limit: String(storyIds.length),
        });
      } catch {
        storyTitles = [];
      }
    }
    const titleById = new Map(storyTitles.map((item) => [String(item.id), String(item.title || "Без названия")]));
    const context = relevantFacts.map((item) => {
      const occurredAt = item.occurred_at ? String(item.occurred_at).slice(0, 10) : "";
      const title = titleById.get(String(item.story_id || ""));
      const source = title ? ` [история: «${title}»]` : "";
      return `- ${occurredAt ? `[${occurredAt}]` : ""}${source} ${String(item.fact || "").trim()}`;
    }).join("\n").slice(0, 9000);

    // Never replay the full user-authored message into a character prompt.
    // Direct evidence is restricted to this character's own source messages;
    // a legacy or malformed known_by array must not widen the evidence set.
    const visibleSourceMessages = sourceMessages.filter((message) =>
      message.role === "assistant" && String(message.character_id || "") === characterKey
    );
    const directEvidence = visibleSourceMessages.length
      ? formatStoryTranscript(visibleSourceMessages, roster, "Макс").slice(-6000)
      : "";
    return { context, directEvidence };
  };
}
