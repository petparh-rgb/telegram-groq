import { readFileSync } from "node:fs";

const dictionaryUrl = new URL("../data/profanity-dictionary-ru.json", import.meta.url);
const dictionary = JSON.parse(readFileSync(dictionaryUrl, "utf8"));

const RESERVED_LEVELS = Object.freeze({ restrained: 0, natural: 1, expressive: 2, rough: 3 });

function inferLevel(character = {}) {
  const voice = [character.speech_style, character.personality].filter(Boolean).join(" ").toLowerCase();
  if (/сдержан|интеллигент|формальн|вежлив|спокойн/.test(voice)) return RESERVED_LEVELS.restrained;
  if (/груб|резк|дерз|вспыльчив|агрессив|матер|нецензур/.test(voice)) return RESERVED_LEVELS.rough;
  if (/раскован|эмоционал|прямолин|уличн|развязн/.test(voice)) return RESERVED_LEVELS.expressive;
  return RESERVED_LEVELS.natural;
}

export function buildProfanityContext(character = {}, adultMode = false) {
  if (!adultMode) return "";
  const level = inferLevel(character);
  const levelName = Object.keys(RESERVED_LEVELS).find((key) => RESERVED_LEVELS[key] === level);
  const selected = level === 0
    ? dictionary.categories.mild
    : level === 1
      ? [...dictionary.categories.mild, ...dictionary.categories.colloquial]
      : level === 2
        ? [...dictionary.categories.colloquial, ...dictionary.categories.strong]
        : [...dictionary.categories.strong, ...dictionary.categories.emotional_phrases];
  return [
    "ИНДИВИДУАЛЬНАЯ РЕЧЬ И ненормативная ЛЕКСИКА (ТОЛЬКО РЕЖИМ 18+):",
    `Уровень экспрессии: ${levelName}.`,
    `Подходящий словарь-подсказка: ${selected.join("; ")}.`,
    "Используй эти слова только если они естественны для характера, эмоции и конкретной реплики. Это примеры, а не обязательные вставки.",
    "Не добавляй мат в каждое предложение, не повторяй одни и те же ругательства и не превращай речь в бессвязный поток брани.",
    "Различай эмоциональную брань, дружескую грубоватость и адресное оскорбление. Не унижай собеседника без причины, заложенной в характере и ситуации.",
    "Сдержанный персонаж может вообще не материться; грубый персонаж может выражаться резко, но сохраняет собственную лексику и индивидуальный ритм речи."
  ].join("\\n");
}

export { dictionary as profanityDictionary };
