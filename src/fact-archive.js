export const FACT_ARCHIVE_BATCH_SIZE = 20;

export function selectFactArchiveBatch(pendingMessages, batchSize = FACT_ARCHIVE_BATCH_SIZE, flushAll = false) {
  if (!Array.isArray(pendingMessages) || !Number.isInteger(batchSize) || batchSize < 1) return [];
  if (!pendingMessages.length || (!flushAll && pendingMessages.length < batchSize)) return [];
  return pendingMessages.slice(0, batchSize);
}

export function buildFactArchiveCursorFilter(cursor) {
  const createdAt = String(cursor?.last_processed_created_at || "");
  const messageId = String(cursor?.last_processed_message_id || "");
  if (!createdAt || !messageId) return {};
  return {
    or: `(created_at.gt.${createdAt},and(created_at.eq.${createdAt},id.gt.${messageId}))`,
  };
}

function cleanJsonText(value) {
  return String(value || "")
    .trim()
    .replace(/^\`\`\`(?:json)?\s*/i, "")
    .replace(/\s*\`\`\`$/, "");
}

export function parseFactArchiveResponse(value) {
  try {
    const parsed = JSON.parse(cleanJsonText(value));
    return Array.isArray(parsed?.facts) ? parsed.facts : null;
  } catch {
    return null;
  }
}

function normalizeFactKey(value) {
  return String(value || "")
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[^а-яa-z0-9]+/giu, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 240);
}

export function normalizeArchivedFacts(rawFacts, sourceMessages, characterIds) {
  const messages = Array.isArray(sourceMessages) ? sourceMessages : [];
  const allowedMessageIds = new Set(messages.map((message) => String(message.id)).filter(Boolean));
  const allowedCharacterIds = new Set((characterIds || []).map(String));
  const messageById = new Map(messages.map((message) => [String(message.id), message]));
  const seen = new Set();
  const normalized = [];

  for (const raw of Array.isArray(rawFacts) ? rawFacts : []) {
    const fact = String(raw?.fact || "").trim().slice(0, 350);
    if (fact.length < 12) continue;

    const sourceMessageIds = [...new Set(
      (Array.isArray(raw.source_message_ids) ? raw.source_message_ids : [])
        .map(String)
        .filter((id) => allowedMessageIds.has(id))
    )];
    if (!sourceMessageIds.length) continue;

    const participantIds = new Set(
      (Array.isArray(raw.participant_ids) ? raw.participant_ids : [])
        .map(String)
        .filter((id) => allowedCharacterIds.has(id))
    );
    const authorIds = new Set();
    for (const id of sourceMessageIds) {
      const message = messageById.get(id);
      if (message?.role === "assistant" && message.character_id) {
        const authorId = String(message.character_id);
        if (allowedCharacterIds.has(authorId)) {
          authorIds.add(authorId);
          participantIds.add(authorId);
        }
      }
    }
    // The model's participant_ids and known_by are both claims, not evidence.
    // Only characters who authored one of the exact source messages are
    // deterministically known to have seen/heard the fact in this batch.
    // A silent participant or a claimed recipient may be a real witness, but
    // without an authored source message we cannot safely grant them knowledge.
    const knownBy = new Set(authorIds);
    // In a one-character story, a user message is necessarily addressed to
    // that sole character. Preserve those direct disclosures even when the
    // batch boundary separates the user message from the character's reply.
    if (!knownBy.size && allowedCharacterIds.size === 1
      && sourceMessageIds.some((id) => messageById.get(id)?.role === "user")) {
      knownBy.add([...allowedCharacterIds][0]);
    }
    if (!knownBy.size) continue;
    const factKey = normalizeFactKey(fact);
    if (!factKey || seen.has(factKey)) continue;
    seen.add(factKey);

    const sourceTimes = sourceMessageIds
      .map((id) => Date.parse(messageById.get(id)?.created_at || ""))
      .filter(Number.isFinite);
    normalized.push({
      fact,
      fact_key: factKey,
      source_message_ids: sourceMessageIds,
      participant_ids: [...participantIds],
      known_by: [...knownBy],
      importance: Math.max(1, Math.min(5, Math.round(Number(raw.importance) || 2))),
      occurred_at: sourceTimes.length
        ? new Date(Math.min(...sourceTimes)).toISOString()
        : new Date().toISOString(),
    });
  }

  return normalized.slice(0, 20);
}

function searchTokens(value) {
  return new Set(
    String(value || "")
      .toLocaleLowerCase("ru-RU")
      .replace(/ё/g, "е")
      .match(/[а-яa-z0-9]{3,}/giu) || []
  );
}

export function rankRelevantArchivedFacts(facts, characterId, query, limit = 8) {
  const queryTokens = searchTokens(query);
  return (Array.isArray(facts) ? facts : [])
    .filter((item) => Array.isArray(item.known_by)
      && item.known_by.map(String).includes(String(characterId)))
    .map((item) => {
      const tokens = searchTokens(item.fact);
      let overlap = 0;
      for (const token of queryTokens) if (tokens.has(token)) overlap++;
      return {
        ...item,
        relevance: overlap,
        score: overlap * 10 + Math.max(1, Math.min(5, Number(item.importance) || 1)),
      };
    })
    .sort((a, b) => b.score - a.score)
    .filter((item) => queryTokens.size === 0 || item.relevance > 0)
    .slice(0, Math.max(1, limit));
}
