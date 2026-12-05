const FEMALE_NAME_FALLBACK = new Set([
  "алина", "анна", "виктория", "дарья", "софия", "сюзи", "сузи", "сьюзи",
]);
const DMITRY_ARTEM_NAMES = new Set(["дмитрий", "дима", "артем"]);

function normalizedName(value) {
  return String(value || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
}

function isFemale(character) {
  const gender = normalizedName(character?.gender);
  if (["female", "woman", "ж", "жен", "женский", "женщина", "женский пол", "девушка"].includes(gender)) return true;
  return FEMALE_NAME_FALLBACK.has(normalizedName(character?.name));
}

function isDmitryOrArtem(character) {
  return DMITRY_ARTEM_NAMES.has(normalizedName(character?.name));
}

export function canCharactersShareKnowledge(sender, recipient) {
  if (!sender || !recipient || String(sender.id) === String(recipient.id)) return false;
  const senderName = normalizedName(sender.name);
  const recipientName = normalizedName(recipient.name);
  const dimaArtemPair = isDmitryOrArtem(sender)
    && isDmitryOrArtem(recipient)
    && senderName !== recipientName;
  const femaleFriendCircle = isFemale(sender) && isFemale(recipient);
  return dimaArtemPair || femaleFriendCircle;
}

/**
 * Give the simulator isolated, character-labelled knowledge blocks. The model
 * may propose a disclosure, but the validator below checks the source event and
 * the social relationship before anything is persisted.
 */
export function filterCharacterVisibleWorldEvents(events, characterId) {
  const id = String(characterId || "");
  if (!id) return [];
  return (Array.isArray(events) ? events : []).filter((event) =>
    Array.isArray(event?.known_by)
    && event.known_by.map(String).includes(id)
    && (event.event_type !== "story_fact"
      || (Array.isArray(event.participant_ids) && event.participant_ids.map(String).includes(id)))
  );
}

export function buildPerCharacterKnowledgeContext(events, characters, limit = 10) {
  const result = {};
  for (const character of Array.isArray(characters) ? characters : []) {
    const id = String(character?.id || "");
    if (!id) continue;
    const known = filterCharacterVisibleWorldEvents(events, id)
      .sort((a, b) => Date.parse(b.occurred_at || "") - Date.parse(a.occurred_at || ""))
      .slice(0, Math.max(1, Math.min(20, Number(limit) || 10)))
      .map((event) => ({
        source_event_key: String(event.event_key || ""),
        occurred_at: event.occurred_at || null,
        description: String(event.description || "").slice(0, 700),
      }));
    result[id] = known;
  }
  return result;
}

export function normalizeKnowledgeTransfers(transfers, characters, sourceEvents, elapsedHours) {
  const characterById = new Map((Array.isArray(characters) ? characters : [])
    .filter((character) => character?.id != null)
    .map((character) => [String(character.id), character]));
  const sourceByKey = new Map((Array.isArray(sourceEvents) ? sourceEvents : [])
    .filter((event) => event?.event_key)
    .map((event) => [String(event.event_key), event]));
  const accepted = [];
  const seen = new Set();

  for (const transfer of (Array.isArray(transfers) ? transfers : []).slice(0, 4)) {
    const senderId = String(transfer?.sender_character_id || "");
    const recipientId = String(transfer?.recipient_character_id || "");
    const sourceEventKey = String(transfer?.source_event_key || "");
    const source = sourceByKey.get(sourceEventKey);
    const sender = characterById.get(senderId);
    const recipient = characterById.get(recipientId);
    // Persist only the exact source fact. Model-authored wording could add
    // unrelated information that the sender never knew.
    const messageText = String(source?.description || "").trim().slice(0, 700);
    const pairKey = [senderId, recipientId, sourceEventKey].sort().join(":");

    if (!sender || !recipient || !source || !messageText
      || senderId === recipientId
      || seen.has(pairKey)
      || !Array.isArray(source.known_by)
      || !source.known_by.map(String).includes(senderId)
      || (source.event_type === "story_fact"
        && (!Array.isArray(source.participant_ids) || !source.participant_ids.map(String).includes(senderId)))
      || source.known_by.map(String).includes(recipientId)
      || !canCharactersShareKnowledge(sender, recipient)) continue;

    seen.add(pairKey);
    accepted.push({
      source_event_key: sourceEventKey,
      source_description: String(source.description || "").slice(0, 700),
      sender_character_id: senderId,
      recipient_character_id: recipientId,
      sender_name: String(sender.name || "Персонаж"),
      recipient_name: String(recipient.name || "Персонаж"),
      message_text: messageText,
      importance: Math.max(1, Math.min(5, Number(source.importance) || 2)),
      hours_ago: Math.max(0, Math.min(
        Number(elapsedHours) || 0,
        Number(transfer.hours_ago) || 0
      )),
    });
  }
  return accepted;
}
