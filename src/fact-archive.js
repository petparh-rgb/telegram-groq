import { findCharacterIdentityConflicts } from "./story-output-guard.js";
import {normalizeParticipationIntervals,participationAllowsSources} from "./story-participation-intervals.js";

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

// Invitation events provide a durable lower bound on firsthand knowledge.
// Bigint message IDs must be compared without Number rounding.
export function messageAtOrAfterJoin(messageId, joinMessageId) {
  if (joinMessageId === null || joinMessageId === undefined) return true;
  const id=String(messageId??""),join=String(joinMessageId);
  return /^\d+$/.test(id)&&/^\d+$/.test(join)&&BigInt(id)>=BigInt(join);
}

export const SOFIA_LESSON_KEY_PREFIX = "sofia lesson ";

export function normalizeArchivedFacts(rawFacts, sourceMessages, characterIds, characterRoster = [], joinMessageIds = new Map(), participationRowsByCharacter = null) {
  const messages = Array.isArray(sourceMessages) ? sourceMessages : [];
  const allowedMessageIds = new Set(messages.map((message) => String(message.id)).filter(Boolean));
  const allowedCharacterIds = new Set((characterIds || []).map(String));
  const messageById = new Map(messages.map((message) => [String(message.id), message]));
  const intervalsByCharacter=new Map();
  if(participationRowsByCharacter!==null){
    if(!(participationRowsByCharacter instanceof Map))throw Error("Participation ledger not confirmed");
    for(const id of allowedCharacterIds){
      intervalsByCharacter.set(id,normalizeParticipationIntervals(participationRowsByCharacter.get(id)));
    }
  }
  const seen = new Set();
  const normalized = [];

  for (const raw of Array.isArray(rawFacts) ? rawFacts : []) {
    const lesson = raw?.sofia_lesson === true;
    const fact = String(raw?.fact || "").trim().slice(0, lesson ? 240 : 350);
    if (fact.length < 12) continue;
    // Do not store a model-generated fact that explicitly renames a registered person.
    if (findCharacterIdentityConflicts(fact, characterRoster, "Макс").length) continue;

    // In a managed history never silently discard an unavailable citation: it
    // could refer to a message from an absent interval or another archive batch.
    if(participationRowsByCharacter!==null&&(!Array.isArray(raw?.source_message_ids)||raw.source_message_ids.some(id=>typeof id!=="string"||!allowedMessageIds.has(id))))continue;
    const sourceMessageIds = [...new Set(
      (Array.isArray(raw.source_message_ids) ? raw.source_message_ids : [])
        .map(String)
        .filter((id) => allowedMessageIds.has(id))
    )];
    if (!sourceMessageIds.length) continue;

    // The extractor's participant_ids and known_by are claims, not evidence.
    // Derive both sets only from characters who actually authored a cited
    // source message. This intentionally prefers a missing archive entry over
    // leaking a private fact to a silent/nonparticipating cast member.
    const authorIds = new Set();
    for (const id of sourceMessageIds) {
      const message = messageById.get(id);
      if (message?.role === "assistant" && message.character_id) {
        const authorId = String(message.character_id);
        // Do not infer that a late arrival witnessed an earlier event merely
        // because the extractor cites both an old message and a later reply.
        // Explicit retellings can be archived from their later sources alone.
        if (allowedCharacterIds.has(authorId) && (participationRowsByCharacter!==null?participationAllowsSources(sourceMessageIds,intervalsByCharacter.get(authorId)):sourceMessageIds.every(sourceId=>messageAtOrAfterJoin(sourceId,joinMessageIds.get(authorId))))) authorIds.add(authorId);
      }
    }
    if (lesson) {
      const excerpt = fact.replace(/\s+/gu, " ");
      const source = sourceMessageIds.length === 1 ? messageById.get(sourceMessageIds[0]) : null;
      const author = source && characterRoster.find(person => String(person.id) === String(source.character_id));
      if (!authorIds.has(String(source?.character_id)) ||
          String(author?.name || "").trim().toLocaleLowerCase("ru-RU") !== "софия" ||
          !String(source.content || "").replace(/\s+/gu, " ").includes(excerpt)) continue;
    }
    const participantIds = new Set(authorIds);
    const knownBy = new Set(authorIds);
    if (!knownBy.size) continue;
    const factKey = lesson ? SOFIA_LESSON_KEY_PREFIX + sourceMessageIds[0] : normalizeFactKey(fact);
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


/** A rejected extraction must not be mistaken for an intentionally empty batch. */
export function validateArchiveBatchResult(rawFacts, normalizedFacts) {
  if (!Array.isArray(rawFacts) || !Array.isArray(normalizedFacts)) {
    throw new TypeError("Invalid archive batch result");
  }
  if (rawFacts.length > 0 && normalizedFacts.length === 0) {
    throw new Error("All extracted archive facts failed source validation");
  }
  return normalizedFacts;
}

function searchTokens(value) {
  return new Set(
    String(value || "")
      .toLocaleLowerCase("ru-RU")
      .replace(/ё/g, "е")
      .match(/[а-яa-z0-9]{3,}/giu)
      ?.map((token) => token.replace(/(иями|ями|ами|ого|ему|ому|ыми|ими|ая|яя|ое|ее|ые|ие|ой|ей|ом|ем|ам|ям|ах|ях|ов|ев|ы|и|а|я|у|ю|е|о)$/u, ""))
      .filter((token) => token.length >= 3) || []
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
