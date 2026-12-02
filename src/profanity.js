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
    words: [...dictionary.categories.strong, ...dictionary.categories.extreme, ...dictionary.categories.emotional_phrases],
  },
});

function getSelectedLevel(requestedLevel = "moderate") {
  return LEVELS[requestedLevel] ? requestedLevel : "moderate";
}

export function buildProfanityContext(character = {}, adultMode = false, requestedLevel = "moderate") {
  if (!adultMode) return "";
  const selected = LEVELS[getSelectedLevel(requestedLevel)];
  const voice = [character.speech_style, character.personality].filter(Boolean).join(" ");
  return [
    "ИНДИВИДУАЛЬНАЯ РЕЧЬ И НЕНормативНАЯ ЛЕКСИКА (ТОЛЬКО РЕЖИМ 18+):",
    `Выбранный пользователем уровень ненормативной лексики: ${selected.label}.`,
    `Словарь-подсказка соответствующего уровня: ${selected.words.join("; ")}.`,
    `Индивидуальный стиль персонажа: ${voice || "естественная разговорная речь"}.`,
    "Соблюдай выбранный уровень буквально. На уровне «жёсткий» не смягчай обсценную лексику, не заменяй её эвфемизмами и не своди речь к словам «блин», «хрен» и «капец»: используй полноценный русский мат из словаря, включая самые грубые формы и устойчивые выражения, если это соответствует моменту. При этом не превращай каждую реплику в сплошную ругань.",
    "Используй ненормативную лексику естественно, когда это соответствует эмоции и ситуации. Не вставляй мат механически в каждую реплику и не повторяй одни и те же выражения.",
    "Сдержанный или интеллигентный персонаж может выражаться реже и выбирать более характерные ему слова; грубый персонаж может использовать более резкую лексику в пределах выбранного уровня."
  ].join("\n");
}

export function buildNarrationProfanityContext(adultMode = false, requestedLevel = "moderate") {
  if (!adultMode) return "";
  const selected = LEVELS[getSelectedLevel(requestedLevel)];
  return [
    "ЕДИНЫЙ СТИЛЬ АВТОРСКОГО ПОВЕСТВОВАНИЯ (ТОЛЬКО РЕЖИМ 18+):",
    `Для всего авторского повествования действует выбранный пользователем уровень ненормативной лексики: ${selected.label}.`,
    `Лексические ориентиры этого уровня: ${selected.words.join("; ")}.`,
    "Это правило относится ко всему повествовательному тексту без исключений и НЕ зависит от характера, воспитания, профессии, интеллигентности или индивидуального стиля речи персонажа, от чьего лица сейчас генерируется ответ.",
    "Применяй выбранный уровень в авторских описаниях действий, движений, эмоций, реакций, обстановки, атмосферы и событий так же последовательно, как в остальном тексте истории. Не смягчай и не стерилизуй повествование только потому, что персонаж обычно говорит сдержанно.",
    "Выбирай выражения по интенсивности выбранного уровня и эмоциональному контексту сцены. На уровне «жёсткий» используй именно обсценные, а не только бытовые ругательства; не смягчай их звёздочками, сокращениями или эвфемизмами. Не добавляй ругань в каждое предложение механически, не повторяй одни и те же слова и не превращай повествование в бессвязный набор ругательств.",
    "Это правило управляет только авторским повествованием. Реплики персонажей по-прежнему учитывают их индивидуальные характеры и стили речи, но не могут понизить установленный для повествования уровень."
  ].join("\n");
}

export { dictionary as profanityDictionary, LEVELS as profanityLevels };
