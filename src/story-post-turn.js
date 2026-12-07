// Scene reconstruction and relationship persistence depend on the same saved
// dialogue, not on each other's output. Keep at most two branches in flight.
// Wait for both, even if one rejects: the caller's chat lease must remain held.
export async function runStoryPostTurn({
  updateScene, updatePairRelations, updatePlayerRelations,
  now = Date.now, onTiming = () => {},
}) {
  const started = now();
  const timings = {};
  async function measure(name, task) {
    const start = now();
    try {
      return await task();
    } finally {
      timings[name + "Ms"] = Math.max(0, now() - start);
    }
  }
  const [scene, relationships] = await Promise.allSettled([
    measure("scene", updateScene),
    (async () => {
      const pair = await measure("pairRelations", updatePairRelations);
      const player = await measure("playerRelations", updatePlayerRelations);
      return pair === true && player === true;
    })(),
  ]);
  onTiming({ ...timings, totalMs: Math.max(0, now() - started) });
  if (scene.status === "rejected") throw scene.reason;
  if (relationships.status === "rejected") throw relationships.reason;
  return relationships.value;
}

// Automatic recovery only runs the derived writes for an exact, delivered
// scene. A missing delivery marker cannot tell us whether Telegram sent it.
export async function recoverDeliveredGroupTurn({ story, turn, chatId, messageId, readReplies, complete }) {
  if (!turn?.id || turn.processed_at || turn.mini_story_turn || turn.turn_generation_mode !== "group"
    || String(turn.telegram_chat_id) !== String(chatId)
    || !Number.isSafeInteger(Number(turn.telegram_message_id))
    || Number(turn.telegram_message_id) <= 0
    || !Number.isSafeInteger(Number(messageId))
    || Number(turn.telegram_message_id) >= Number(messageId)) return false;

  const expected = turn.turn_responder_ids;
  if (!Array.isArray(expected) || !expected.length || new Set(expected.map(String)).size !== expected.length) return false;
  const replies = await readReplies(story.id, turn.telegram_chat_id, turn.telegram_message_id);
  if (!Array.isArray(replies)) throw new Error("Saved group replies could not be verified");
  if (replies.length !== expected.length) return false;

  const byCharacter = new Map(replies.map(reply => [String(reply.character_id), reply]));
  const roster = new Map(story.characters.map(character => [String(character.id), character]));
  const dialogue = expected.map(id => {
    const character = roster.get(String(id));
    const reply = byCharacter.get(String(id));
    const answer = String(reply?.content || "").trim();
    return character && reply?.delivered_at && answer ? { character, answer } : null;
  });
  if (dialogue.some(item => item === null)) return false;

  await complete(turn, dialogue);
  return true;
}

export function readDeliveredMiniDialogue(turn, replies, characters) {
  const expected = turn?.turn_responder_ids?.map(String);
  if (!turn?.mini_story_turn || turn.processed_at || !Array.isArray(expected) || !expected.length ||
      new Set(expected).size !== expected.length || replies.length !== expected.length) return null;
  const roster = new Map(characters.map(character => [String(character.id), character]));
  const saved = new Map(replies.map(reply => [String(reply.character_id), reply]));
  const dialogue = expected.map(id => {
    const character = roster.get(id);
    const reply = saved.get(id);
    const answer = String(reply?.content || "").trim();
    return character && reply?.delivered_at && answer ? { character, answer } : null;
  });
  return dialogue.every(Boolean) ? dialogue : null;
}
