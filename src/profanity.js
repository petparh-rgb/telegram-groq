import { readFileSync } from "node:fs";

const dictionaryUrl = new URL("../data/profanity-dictionary-ru.json", import.meta.url);
const dictionary = JSON.parse(readFileSync(dictionaryUrl, "utf8"));

const LEVELS = Object.freeze({
  mild: { label: "мягкий", words: dictionary.categories.mild },
  moderate: {
    label: "умеренный",
    words: [...dictionary.categories.mild, ...dictionary.categories.colloquial],
  },
  expressive: {
    label: "выраженный",
    words: [...dictionary.categories.colloquial, ...dictionary.categories.strong],
  },
  strong: {
    label: "жёсткий",
    words: [...dictionary.categories.strong, ...dictionary.categories.emotional_phrases],
  },
});

export function buildProfanityContext(character = {}, adultMode = false, requestedLevel = "moderate") {
  if (!adultMode) return "";
  const level = LEVELS[requestedLevel] ? requestedLevel : "moderate";
  const selected = LEVELS[level];
  const voice = [character.speech_style, character.personality].filter(Boolean).join(" ");
  return [
    "ИНДИВИДУАЛЬНАЯ РЕЧЬ И НЕНормативНАЯ ЛЕКСИКА (ТОЛЬКО РЕЖИМ 18+):",
    `Выбранный пользователем уровень ненормативной лексики: ${selected.label}.`,
    `Словарь-подсказка соответствующего уровня: ${selected.words.join("; ")}.`,
    `Индивидуальный стиль персонажа: ${voice || "естественная разговорная речь"}.`,
    "Соблюдай выбранный пользователем уровень как общий ориентир для интенсивности брани, но сохраняй индивидуальную манеру речи персонажа.",
    "Используй ненормативную лексику естественно, когда это соответствует эмоции и ситуации. Не вставляй мат механически в каждую реплику и не повторяй одни и те же выражения.",
    "Сдержанный или интеллигентный персонаж может выражаться реже и выбирать более характерные ему слова; грубый персонаж может использовать более резкую лексику в пределах выбранного уровня."
  ].join("\\n");
}

export { dictionary as profanityDictionary, LEVELS as profanityLevels };
