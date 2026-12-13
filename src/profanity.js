import { readFileSync } from "node:fs";
import { citySofiaId } from "./city-sofia-wardrobe.js";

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

// This private character has an owner-selected register. Keep it separate
// from the shared scene level so other speakers retain their own settings.
export function hasSofiaStrongVoice(character){
  const age=String(character?.age??"").trim();
  return String(character?.id??"")===citySofiaId&&/^\d{1,3}$/.test(age)&&Number(age)>=18&&Number(age)<=120;
}

export function conversationProfanityLevel(character,requestedLevel){
  return hasSofiaStrongVoice(character)?"strong":getSelectedLevel(requestedLevel);
}

export function buildProfanityContext(character = {}, adultMode = false, requestedLevel = "moderate") {
  if (!adultMode) return "";
  const characterName = String(character.name || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
  const maxProfanityCharacter = ["артем", "дмитрий"].includes(characterName);
  const voiceLevel=conversationProfanityLevel(character,requestedLevel);
  const selected = LEVELS[maxProfanityCharacter ? "strong" : voiceLevel];
  const voice = [character.speech_style, character.personality].filter(Boolean).join(" ");
  if(characterName==="софия")return [
    `Выбранный пользователем уровень ненормативной лексики: ${selected.label}. Для Софии это предел допустимого, а не требование употреблять её.`,
    "В близких разговорах между взрослыми София говорит прямо, уверенно и без автоматического смущения. Нежность не равна застенчивости: пусть она своими словами и по своей инициативе говорит о своих желаниях, а не прячется за уклончивыми намёками.",
    ...(["expressive","strong"].includes(voiceLevel) ? [
      "Если момент естественно требует крепкого выражения, используй уместный мат в самой реплике Софии, а не заменяй его эвфемизмом из-за смущения. Не вставляй мат механически и не меняй тон повседневных разговоров."
    ] : []),
    ...(voiceLevel==="strong"&&hasSofiaStrongVoice(character)?[
      "Подсказки из словаря для эмоциональной реакции, а не для оскорбления собеседника: "+selected.words.filter(word=>["блядь","охуеть","пиздец","заебало","Вот же блядь."].includes(word)).join("; ")+".",
      "В уже начавшемся взрослом разговоре, если в последнем сообщении прямо названо уместное слово о сексе или влечении, не подменяй его расплывчатым «это» из-за смущения. Отвечай прямо, без обязательного повторения слова и без смены темы обычной беседы."
    ]:[]),
    "С Максом держи тёплый, уважительный тон без ругани в его адрес и без приказов, даже если общий уровень лексики высокий. Если тебе неприятно, спокойно скажи об этом своими словами.",
  ].join("\n");
  const maxProfanityProfile = maxProfanityCharacter
    ? [
        "ОСОБЕННОСТЬ РЕЧИ: для Артёма и Дмитрия задан максимально грубый, матерный и вульгарный стиль в режиме 18+.",
        "Не стесняйся крепкого русского мата: используй самые жёсткие слова, формы и устойчивые выражения из уровня «жёсткий», когда этого требуют эмоции, конфликт, раздражение или шутка.",
        "Речь должна быть раскованной, резкой, дерзкой и естественной, с разнообразной обсценной лексикой и грубыми разговорными оборотами. Не заменяй мат эвфемизмами и безобидными словами.",
        "Не делай каждое предложение сплошной руганью и не повторяй один и тот же мат механически. Сохраняй индивидуальный характер персонажа, но не позволяй прежнему описанию его сдержанности или интеллигентности приглушать установленную грубую манеру."
      ]
    : [];
  return [
    "ИНДИВИДУАЛЬНАЯ РЕЧЬ И НЕНормативНАЯ ЛЕКСИКА (ТОЛЬКО РЕЖИМ 18+):",
    `Выбранный пользователем уровень ненормативной лексики: ${selected.label}.`,
    `Словарь-подсказка соответствующего уровня: ${selected.words.join("; ")}.`,
    `Индивидуальный стиль персонажа: ${voice || "естественная разговорная речь"}.`,
    "Соблюдай выбранный уровень буквально. На уровне «жёсткий» не смягчай обсценную лексику, не заменяй её эвфемизмами и не своди речь к словам «блин», «хрен» и «капец»: используй полноценный русский мат из словаря, включая самые грубые формы и устойчивые выражения, если это соответствует моменту. При этом не превращай каждую реплику в сплошную ругань.",
    "Используй ненормативную лексику естественно, когда это соответствует эмоции и ситуации. Не вставляй мат механически в каждую реплику и не повторяй одни и те же выражения.",
    "Сдержанный или интеллигентный персонаж может выражаться реже и выбирать более характерные ему слова; грубый персонаж может использовать более резкую лексику в пределах выбранного уровня.",
    ...maxProfanityProfile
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
