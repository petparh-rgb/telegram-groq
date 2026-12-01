export function formatStoryTranscript(messages, characters = [], playerName = "ПОЛЬЗОВАТЕЛЬ") {
  const roster = new Map(
    characters.map((character) => [String(character.id), character])
  );

  return messages.map((message) => {
    if (message.role === "user") {
      return `${playerName} [ПОЛЬЗОВАТЕЛЬ]: ${message.content}`;
    }

    const character = roster.get(String(message.character_id));
    if (character) {
      return `${character.name} [ID: ${character.id}]: ${message.content}`;
    }

    return `НЕОПОЗНАННЫЙ УЧАСТНИК [character_id: ${message.character_id ?? "нет"}]: ${message.content}`;
  }).join("\n");
}

function normalizeForRepetition(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^а-яa-z0-9]+/gi, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function splitSentences(value) {
  return String(value || "")
    .replace(/\r/g, "")
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((part) => part.trim().replace(/^[-—•*\s]+/, ""))
    .filter((part) => part.length >= 35 && part.split(/\s+/).length >= 6);
}

function sentenceSimilarity(left, right) {
  const a = new Set(normalizeForRepetition(left).split(" ").filter((word) => word.length > 2));
  const b = new Set(normalizeForRepetition(right).split(" ").filter((word) => word.length > 2));
  if (a.size < 6 || b.size < 6) return 0;
  let intersection = 0;
  for (const word of a) if (b.has(word)) intersection++;
  return intersection / Math.min(a.size, b.size);
}

export function findRepetitions(answer, previousReplies = []) {
  const sentences = splitSentences(answer);
  const issues = [];
  const seen = [];
  const normalizedAnswer = normalizeForRepetition(answer);
  const answerWordCount = normalizedAnswer.split(" ").filter(Boolean).length;

  // Catch duplicated short or paragraph-length replies even when they do not
  // contain a sentence long enough for splitSentences().
  if (normalizedAnswer) {
    for (const reply of previousReplies) {
      const normalizedReply = normalizeForRepetition(reply);
      if (!normalizedReply) continue;
      const replyWordCount = normalizedReply.split(" ").filter(Boolean).length;
      if (
        normalizedAnswer === normalizedReply ||
        (answerWordCount >= 5 && replyWordCount >= 5 &&
          sentenceSimilarity(answer, reply) >= 0.82)
      ) {
        issues.push("Повтор всей реплики: " + String(reply).slice(0, 220));
        break;
      }
    }
  }

  for (const sentence of sentences) {
    const normalized = normalizeForRepetition(sentence);
    const duplicateInside = seen.some((prior) =>
      normalized === normalizeForRepetition(prior) ||
      sentenceSimilarity(sentence, prior) >= 0.82
    );
    if (duplicateInside) {
      issues.push("Повтор внутри ответа: " + sentence);
      continue;
    }
    seen.push(sentence);

    const duplicateBefore = previousReplies.some((reply) =>
      splitSentences(reply).some((prior) =>
        normalized === normalizeForRepetition(prior) ||
        sentenceSimilarity(sentence, prior) >= 0.86
      )
    );
    if (duplicateBefore) {
      issues.push("Повтор недавней реплики: " + sentence);
    }
  }

  return [...new Set(issues)].slice(0, 6);
}

export function buildAntiRepetitionContext(messages, characters = [], currentCharacterId = null) {
  const roster = new Map(
    characters.map((character) => [String(character.id), character])
  );
  const recent = messages.slice(-18);
  if (!recent.length) return "Недавних реплик пока нет.";

  return recent.map((message) => {
    if (message.role === "user") {
      return `Пользователь: ${String(message.content || "").slice(0, 500)}`;
    }
    const character = roster.get(String(message.character_id));
    const label = character
      ? `${character.name} [ID: ${character.id}]`
      : `Неопознанный участник [ID: ${message.character_id ?? "нет"}]`;
    const own = String(message.character_id) === String(currentCharacterId)
      ? " (ТВОЯ ПРЕДЫДУЩАЯ РЕПЛИКА)"
      : "";
    return `${label}${own}: ${String(message.content || "").slice(0, 700)}`;
  }).join("\n");
}


export function formatSceneContinuityContext({
  story = {},
  characters = [],
  previousState = "",
  transcript = "",
  latestEvent = "",
} = {}) {
  const roster = characters.map((character) =>
    `- ${character.name || "Без имени"} [ID: ${character.id ?? "неизвестен"}]`
  ).join("\n") || "Список персонажей недоступен.";

  return [
    "ИСТОРИЯ: " + (story.title || "Без названия"),
    "НАЧАЛЬНАЯ СЦЕНА (только исходная точка): " + (story.scene || "Не указана"),
    "ДОЛГОСРОЧНОЕ РЕЗЮМЕ ИСТОРИИ (может содержать важные прежние события): " + (story.summary || "Нет."),
    "СПИСОК УЧАСТНИКОВ И ИХ ID:\n" + roster,
    "ПРЕДЫДУЩИЙ СНИМОК (может быть устаревшим):\n" + (previousState || "Нет."),
    "ХРОНОЛОГИЯ ПОСЛЕДНИХ СОБЫТИЙ ОТ СТАРЫХ К НОВЫМ:\n" + (transcript || "Сообщений пока нет."),
    latestEvent
      ? "ПОСЛЕДНЯЯ СОХРАНЁННАЯ РЕПЛИКА (она также присутствует в хронологии; использовать как контрольную точку):\n" + latestEvent
      : "",
    "ЗАДАЧА: пересобери состояние после учёта всей хронологии. Не копируй устаревшие факты из снимка, если поздние сообщения их изменили.",
  ].filter(Boolean).join("\n\n");
}
