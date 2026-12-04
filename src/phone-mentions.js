import { resolveCharacterMentions } from "./character-mentions.js";

function normalizeId(value) {
  return String(value ?? "").trim();
}

function resolveSpeaker(message, namesById) {
  if (message?.speaker_type === "user") return "Макс";
  const id = normalizeId(message?.character_id);
  const name = namesById.get(id);
  return name ? name + " [ID: " + id + "]" : "Персонаж звонка" + (id ? " [ID: " + id + "]" : "");
}

export function buildPhoneMentionContext({
  transcript = [],
  continuitySummary = "",
  characters = [],
  callerCharacterId = null,
} = {}) {
  const directory = (Array.isArray(characters) ? characters : [])
    .filter((character) => character?.id && character?.name)
    .map((character) => ({
      id: normalizeId(character.id),
      name: String(character.name).trim(),
    }));
  const namesById = new Map(directory.map((character) => [character.id, character.name]));
  const seen = new Map();
  const evidence = [];
  const ambiguous = [];

  const inspect = (source, speaker, content) => {
    const text = String(content || "").trim();
    if (!text) return;
    const resolution = resolveCharacterMentions(text, directory);
    if (!resolution.mentions.length && !resolution.ambiguous.length) return;

    for (const mention of resolution.mentions) {
      const current = seen.get(mention.id) || { ...mention, speakers: new Set(), forms: new Set() };
      current.speakers.add(speaker);
      current.forms.add(mention.matchedText);
      seen.set(mention.id, current);
    }
    for (const item of resolution.ambiguous) {
      ambiguous.push({
        source,
        speaker,
        matchedText: item.matchedText,
        matches: item.matches,
      });
    }

    const names = resolution.mentions.map((item) =>
      item.matchedText + " = " + item.name + " [ID: " + item.id + "]"
    );
    const uncertain = resolution.ambiguous.map((item) =>
      item.matchedText + " = НЕОДНОЗНАЧНО (" +
      item.matches.map((match) => match.name + " [ID: " + match.id + "]").join("; ") + ")"
    );
    evidence.push(
      "- " + source + ", " + speaker + ": «" + text.slice(0, 360) + "»; " +
      [...names, ...uncertain].join("; ")
    );
  };

  const rows = Array.isArray(transcript) ? transcript : [];
  rows.forEach((message, index) => {
    inspect("реплика " + (index + 1), resolveSpeaker(message, namesById), message?.content);
  });
  inspect("сохранённая сводка ранних реплик", "сводка звонка", continuitySummary);

  if (!seen.size && !ambiguous.length) return "";

  const lines = [
    "ИДЕНТИФИКАЦИЯ ЛЮДЕЙ В ТЕЛЕФОННОМ РАЗГОВОРЕ — СВЕРЯЙСЯ С КАНОНИЧЕСКИМИ ID:",
    ...[...seen.values()].map((item) =>
      "- " + item.name + " [ID: " + item.id + "]; варианты упоминания: " +
      [...item.forms].join(", ") + "; упоминали: " + [...item.speakers].join(", ")
    ),
    ...ambiguous.map((item) =>
      "- Неоднозначное имя «" + item.matchedText + "» в " + item.source +
      " (" + item.speaker + "): " +
      item.matches.map((match) => match.name + " [ID: " + match.id + "]").join("; ") +
      ". Не выбирай ID наугад."
    ),
    ...evidence.slice(-12),
    callerCharacterId
      ? "Собеседник по этому звонку — " +
        (namesById.get(normalizeId(callerCharacterId)) || "персонаж") +
        " [ID: " + normalizeId(callerCharacterId) + "]. Это участник звонка."
      : "",
    "ID однозначно определяет личность, но не роль человека в конкретной фразе. По смыслу реплики отдельно определи, кто действует, кому адресованы слова, кого обсуждают и кого предлагают пригласить.",
    "Упомянутый персонаж не становится участником телефонного разговора, не появляется физически и не получает знания о звонке только из-за упоминания. Добавление в сюжет происходит только после отдельного ручного выбора пользователя через кнопку.",
  ];

  return lines.filter(Boolean).join("\n");
}
