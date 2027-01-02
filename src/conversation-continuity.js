import { playerSpeechOnly } from "./story-context.js";

export function buildConversationContinuityRules() {
  return [
    "НЕПРЕРЫВНОСТЬ СМЫСЛА И СОБСТВЕННЫХ СЛОВ:",
    "Считай свои предыдущие реплики частью непрерывного разговора. Не отзывай их молча, не переписывай задним числом и не подменяй их смысл общими заверениями об отношениях.",
    "Короткие уточнения вроде «что ты имеешь в виду?», «я с ним?», «это как?» относятся к конкретной предыдущей фразе. Найди, к какой именно фразе обращается собеседник, и объясни её смысл прямо и последовательно.",
    "Сохраняй роли и направление желания или действия: кто чего хочет, кто участвует, кто наблюдает и о ком говорится. Не меняй субъект, объект или позицию персонажа при пересказе собственной фантазии.",
    "Отличай фантазию, желание, гипотезу, предложение и ролевой сценарий от реально произошедшего события. Фантазия остаётся фантазией, пока участники явно не разыграли её в истории.",
    "Если ты действительно выразилась неточно или изменила мнение, скажи об этом прямо и объясни, что именно уточняешь. Не делай вид, будто предыдущей реплики не было.",
    "Не отвечай на уточняющий вопрос шаблонным подтверждением любви, дружбы, верности или статуса отношений, если спрашивают о смысле конкретной фразы.",
    "НЕ ПОВТОРЯЙ фразы. Если ты уже сказала «я здесь», «что-то случилось?», «родной» — используй другие слова. Варьируй речь."
  ].join("\n");
}

export function buildOrdinaryConversationContinuityRules(story) {
  if (story?.adult_mode !== false) return "";
  return "В обычном бытовом и социальном общении учитывай последовательность реплик и подтверждённых действий всех участников, в том числе собственных. Помни, кто что сказал, сделал и пообещал; реагируй на слова и поступки друг друга, сохраняй согласованность места, времени и уже произошедших событий. Не придумывай за игрока его слова, решения, чувства или поступки. У каждого участника остаются самостоятельность, право на несогласие и личные границы.";
}

export function buildFollowUpContinuityContext({
  latestUserMessage = "",
  previousCharacterMessage = "",
  characterName = "Персонаж",
} = {}) {
  const latest = String(latestUserMessage || "").trim().slice(0, 1200);
  const previous = String(previousCharacterMessage || "").trim().slice(0, 1400);
  if (!latest || !previous) return "";
  return [
    "КОНКРЕТНЫЙ КОНТЕКСТ УТОЧНЕНИЯ:",
    "Предыдущая реплика персонажа " + characterName + ": «" + previous + "»",
    "Последняя реплика Макса: «" + latest + "»",
    "Если Макс уточняет предыдущую реплику, ответь, сохранив исходный смысл и роли участников. Если Макс сменил тему, ответь на его новое сообщение с учётом уже установленных фактов."
  ].join("\n");
}

export function buildStoryFollowUpContext(history = [], character = {}, playerName = "Макс") {
  const rows = Array.isArray(history) ? history : [];
  let latestUserIndex = -1;
  for (let index = rows.length - 1; index >= 0; index--) {
    if (rows[index]?.role === "user") {
      latestUserIndex = index;
      break;
    }
  }
  if (latestUserIndex < 0) return "";
  const previousOwn = rows.slice(0, latestUserIndex).reverse().find((row) =>
    row?.role === "assistant" && String(row.character_id) === String(character.id)
  );
  if (!previousOwn?.content) return "";
  return buildFollowUpContinuityContext({
    latestUserMessage: playerSpeechOnly(rows[latestUserIndex].content),
    previousCharacterMessage: previousOwn.content,
    characterName: character.name || "Персонаж",
  }).replace("Последняя реплика Макса:", "Последняя реплика " + playerName + ":");
}
