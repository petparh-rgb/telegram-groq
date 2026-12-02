export function formatPhoneCallStoryEvent({ characterName, callType, status = "completed", reason = "" }) {
  const direction = callType === "incoming"
    ? "Персонаж позвонил пользователю"
    : "Пользователь позвонил персонажу";
  const outcome = status === "declined"
    ? "Звонок был отклонён."
    : status === "missed"
      ? "Звонок остался без ответа."
      : "Разговор состоялся и завершился.";
  return [
    "СЮЖЕТНОЕ СОБЫТИЕ — ТЕЛЕФОННЫЙ ЗВОНОК",
    `${direction}: ${characterName}.`,
    outcome,
    reason ? `Повод звонка: ${String(reason).slice(0, 500)}` : "",
    "Сам факт звонка является частью хронологии истории.",
    "Содержание разговора известно только пользователю и этому персонажу. Остальные участники не знают сказанного, если не слышали разговор или им о нём не рассказали.",
    "Учитывай последствия звонка и договорённости в дальнейшем. Не делай вид, что звонка не было."
  ].join("\n");
}

export function formatPrivatePhoneTranscript(characterName, messages = []) {
  if (!messages.length) return "";
  const lines = messages.map((message) => {
    const speaker = message.speaker_type === "user"
      ? "Пользователь"
      : characterName;
    return `${speaker}: ${String(message.content || "").trim()}`;
  }).filter((line) => !line.endsWith(": "));
  return lines.length
    ? `Телефонный разговор с пользователем (это личное знание только данного персонажа):\n${lines.join("\n")}`
    : "";
}
