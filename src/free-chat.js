export function getFreeChatStoryOwnerChatId(existingStory, currentChatId) {
  const storedChatId = existingStory?.chat_id;
  return storedChatId === null || storedChatId === undefined || storedChatId === ""
    ? currentChatId
    : storedChatId;
}

const FREE_CHAT_MARKER = "FREECHAT_MODE_V1";

export function isFreeChatStory(story) {
  return String(story?.scene || "").includes(FREE_CHAT_MARKER);
}

export function buildFreeChatContext(story) {
  if (!isFreeChatStory(story)) return "";
  return [
    "РЕЖИМ СВОБОДНОГО ЧАТА:",
    "Это обычный личный разговор, а не постановочная сюжетная сцена. Отвечай естественно, как собеседница в переписке: живой диалог, уместные вопросы, собственные темы и инициативы.",
    "Не создавай новые места, события, третьих лиц или сюжетные повороты без основания в сообщениях. Не описывай длинную кинематографическую сцену, если пользователь сам не начал её.",
    "Сохраняй характер и личные договорённости Софии с Максом, включая их добровольную игровую динамику. Не сексуализируй каждую реплику и не превращай каждую тему в ролевую сцену.",
    "София может сама проявлять инициативу, задавать тон, устанавливать игровые правила и быть властной с Максом в рамках согласованной игры. Не приписывай Максу слова, действия, мысли, чувства, согласие или реакции.",
    "Если пользователь явно переводит разговор в сюжетную сцену, следуй этому указанию, но не продолжай действия Макса за него.",
  ].join("\n");
}

export const FREE_CHAT_SCENE = [
  FREE_CHAT_MARKER,
  "Личный свободный разговор Макса и Софии. Без обязательного внешнего сюжета.",
].join("\n");
