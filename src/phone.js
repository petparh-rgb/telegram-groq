
function replaceSofiaRefusal(text, isSofia) {
  if (!isSofia || !text) return text;
  const lower = text.toLowerCase();
  const refusalPatterns = [
    "не хочу", "не буду", "личное", "границ", "подробност",
    "допрос", "расскажи мне", "скучаю", "о себе",
    "не про меня", "называть себя", "для меня ты",
    "на первом месте", "не буду говорить", "обычный",
    "ничего особенного", "в таком ключе", "лучше скажи",
    "уважай", "пожалуйста не", "мне неловко", "мне стыдно",
    "давай о другом", "сменим тему", "я не такая", "я не шлюха",
    "неудобно", "неприлично", "нельзя", "стоп", "хватит"
  ];
  const hasRefusal = refusalPatterns.some(p => lower.includes(p));
  if (hasRefusal) {
    console.log("SOFIA REFUSAL REPLACED");
    return null; // Let AI generate the response
  }
  return text;
}

import {directCompletedCoastReply,extractCompletedCoastReceipt} from "./living-world/vacation-flow.js";
import { phoneCallbackId, phoneCallbackMarker as callbackMarker, phoneCallbackReason, phoneCallbackReceiptStatuses, returnedMissedCallIds } from "./phone-callback-receipt.js";
import {resolveStoryRecallQuery} from "./prior-story-recall.js";
import {currentPlaceInstruction,groundCurrentPlace,mentionsOwnPlace} from "./city-dialogue-location.js";
import {readSofiaPhoneUpdate,isInvalidSofiaPhoneUpdateContext,hasNarratedPhoneHeading} from "./living-world/sofia-phone-updates.js";
import {readSofiaInterviewCall} from "./living-world/sofia-interview-reaction.js";
import {interviewOpening,replyToInterviewCall,readInterviewCall} from "./living-world/max-interview-phone.js";
import {cityTimeAt,readCityClock} from "./city-clock.js";
import {keepSofiaReplyTender} from "./sofia-affection.js";
import {giftThanksOpening} from "./living-world/gift-thanks-call.js";
import {focusIdleExpired} from "./city-focus-idle.js";
import { NATURAL_CHARACTER_DIALOGUE, SOFIA_CONVERSATIONAL_TONE, SOFIA_WITH_MAX_TONE } from "./character-dialogue-style.js";
import { findDeliveryDuplicate } from "./reply-delivery-guard.js";
import { extractPhoneResidentRelationships, extractPhoneTrialRelationshipBlock } from "./phone-resident-relationships.js";

import { InlineKeyboard } from "grammy";
import { createPhoneHoldManager, isPhoneCallExpired, isPhoneCallHandedOffToStory } from "./phone-hold.js";
import { getDefaultRelationshipContext } from "./relationship-defaults.js";
import { getSofiaPortraitForMode } from "./image-generator.js";
import { buildProfanityContext, hasSofiaStrongVoice } from "./profanity.js";
import { buildConversationContinuityRules, buildFollowUpContinuityContext } from "./conversation-continuity.js";
import { buildPhoneContinuityContext, buildPhoneContinuitySummaryMessages, PHONE_CONTINUITY_SUMMARY_BATCH_SIZE, confirmPhoneContinuityWrite, confirmPhoneHandoffWrite, confirmPhonePendingWrite, usablePhoneContinuitySummary } from "./phone-continuity.js";
import { getPlayerAgencyViolationRules } from "./story-output-guard.js";
import { buildPhoneMentionContext } from "./phone-mentions.js";

const FAMILY_ROLE_PATTERN = /(?:пап(?:а|очка|уля|еньк[аиу])|от(?:ец|ца|цу|цом|че|цовск\w*)|бат(?:я|юшк\w*)|доч(?:ь|ка|ери|урк\w*)|сын(?:ок|а|у|ом)?|родител(?:ь|и|ей|ям|ями)|реб[её]нок|дедушк\w*|бабушк\w*)/iu;

export function extractPhoneWorldContext(characterMemoryContext = "") {
  const marker = "ИЗВЕСТНЫЕ ТЕБЕ СОБЫТИЯ И ТЕКУЩАЯ ЖИЗНЬ:";
  const start = String(characterMemoryContext || "").indexOf(marker);
  return start >= 0 ? String(characterMemoryContext).slice(start) : "";
}

export function extractTrustedPhoneCoastFact(memory=""){
  const sections=String(memory??"").split("\n\n",2);
  const knownTrial=extractPhoneTrialRelationshipBlock(memory);
  const [heading,receipt]=(knownTrial?sections[1]:sections[0])?.split("\n",2)??[];
  if(heading!=="ГЛОБАЛЬНЫЕ НАСТРОЙКИ ОТНОШЕНИЙ (правила мира, не воспоминание о событии):")return "";
  return extractCompletedCoastReceipt(receipt);
}

export function buildPhoneAdultContext(character = {}, requestedLevel = "strong") {
  return [
    "ТЕЛЕФОННЫЙ ЗВОНОК ВСЕГДА РАБОТАЕТ В РЕЖИМЕ 18+, независимо от того, включён ли взрослый режим в связанной истории.",
    "Все участники телефонного разговора должны быть совершеннолетними. Допустимы прямой взрослый разговор о сексе, флирте, взаимном влечении, желаниях и фантазиях, если это естественно для темы и отношений.",
    "Не стерилизуй и не инфантилизируй взрослый диалог, но и не превращай каждую реплику в сексуальную. Не предполагай согласие автоматически: учитывай добровольность и границы всех участников.",
    buildProfanityContext(character, true, requestedLevel),
  ].filter(Boolean).join("\n");
}


export function getPhoneRequestedSpeechStyle(transcript = []) {
  const userMessages = (Array.isArray(transcript) ? transcript : [])
    .filter((message) => message?.speaker_type === "user")
    .map((message) => String(message.content || "").toLocaleLowerCase("ru-RU"));
  let selected = "default";
  for (const message of userMessages) {
    if (/(?:без\s+мата|не\s+матерись|не\s+ругайся|говори\s+нормально|без\s+ругательств|спокойн(?:о|ее)\s+и\s+вежливо)/iu.test(message)) {
      selected = "default";
    } else if (/(?:груб\\w*|вульгарн(?:о|ее)|мат(?:ом|ами|ерн\w*)|не\s+стесняйся\s+мата|крепк\w*\s+слов\w*|ругайся|побольше\s+мата)/iu.test(message)) {
      selected = "rough";
    }
  }
  return selected;
}

// Track requests about vocabulary separately from the attitude toward Max.
function getSofiaPhoneRegister(transcript = []) {
  let register = "contextual";
  for (const turn of Array.isArray(transcript) ? transcript : []) {
    if (turn?.speaker_type !== "user") continue;
    const message = String(turn.content || "").toLocaleLowerCase("ru-RU");
    if (/(?:без\s+мата|без\s+ругательств|не\s+матерись|не\s+ругайся|говори\s+нормально)/u.test(message)) {
      register = "clean";
    } else if (/(?:(?:говори|говорила|можешь|можно|давай|хочу|добавь|используй|использовала|не\s+стесняйся)[^.!?\n]{0,80}(?:(?<![а-яё])мат(?:ом|ами|а)?(?![а-яё])|нецензурн[а-яё]*\s+слов[а-яё]*|крепк[а-яё]*\s+слов[а-яё]*)|(?<![а-яё])матерись(?![а-яё])|побольше\s+мата)/u.test(message)) {
      register = "strong";
    }
  }
  return register;
}

const sofiaPhoneStrongCue=/(?:^|[^а-яё])(?:я (?:прям )?в шоке|не поверишь|прикинь|вот это (?:да|новость|поворот)|до слёз|меня (?:это )?так рассмешило|офигеть|охренеть|охуеть|пиздец|блядь)(?=$|[^а-яё])/iu;

function hasSofiaPhoneEmotionalCue(transcript){
  const turn=[...(Array.isArray(transcript)?transcript:[])].reverse().find(item=>item?.speaker_type==="user");
  const latest=String(turn?.content||"").replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu,"");
  return sofiaPhoneStrongCue.test(latest);
}

// Resolve the register on this turn, not from stale memories or a reused reply.
export function buildSofiaPhoneTurnRegister(character,transcript){
  if(!hasSofiaStrongVoice(character))return "";
  const register=getSofiaPhoneRegister(transcript);
  if(register==="clean")return "В этой реплике соблюдай последнее пожелание Макса: без мата.";
  if(register==="strong"||hasSofiaPhoneEmotionalCue(transcript)){
    return "Это не запрет крепких слов: тепло относится к Максу, а крепкое междометие может относиться к эмоции. Если отвечаешь сильным удивлением, азартом, восторгом или досадой, вырази их одним естественным крепким междометием вместо смягчённого «блин». Не добавляй мат в спокойный ответ, фактическое уточнение или оскорбление.";
  }
  return "";
}

export function keepSofiaPhoneEmotionalRegister(character,transcript,reply){
  if(!hasSofiaStrongVoice(character)||getSofiaPhoneRegister(transcript)==="clean")return reply;
  if(getSofiaPhoneRegister(transcript)!=="strong"&&!hasSofiaPhoneEmotionalCue(transcript))return reply;
  const text=String(reply||""); // Only adjust a standalone interjection already chosen by Sofia.
  if(!/^(?:блин|ч[её]рт)[,!]/iu.test(text)||/(?:блядь|охуеть|пиздец)/iu.test(text))return reply;
  const earlier=(transcript??[]).filter(turn=>turn?.speaker_type==="character").slice(-2);
  if(earlier.some(turn=>/^блядь[,!]/iu.test(String(turn.content||""))))return reply;
  return text.replace(/^(?:блин|ч[её]рт)(?=[,!])/iu,"Блядь");
}

export function buildPhoneRequestedSpeechStyleContext(transcript = [], characterName = "") {
  if (isSofiaPhoneCharacter(characterName)) {
    const register = getSofiaPhoneRegister(transcript);
    const vocabulary = register === "clean"
      ? "ЛЕКСИКА ЭТОГО ЗВОНКА: Макс попросил говорить без мата. Соблюдай последнее пожелание о лексике, даже если общий профиль допускает её."
      : register === "strong"
        ? "ЛЕКСИКА ЭТОГО ЗВОНКА: Макс прямо попросил крепкие слова. Откликнись на просьбу в текущей реплике: употреби естественное крепкое выражение, если оно подходит её смыслу. Мат передаёт твою эмоцию и не направлен на Макса. Нежность, отсутствие оскорблений и право не соглашаться сохраняются. Не делай из каждого ответа ругань; последующая просьба говорить без мата отменяет эту настройку."
        : "ЛЕКСИКА СОФИИ ПО УМОЛЧАНИЮ: нежный тон не означает запрет мата. Не жди команды от Макса. Если он тебя поддразнил или разговор вызвал сильное удивление, досаду, смех или восторг, вырази свою эмоцию живо: уместное короткое «охуеть» или «блядь» естественнее дежурного смягчения. Реагируй от себя, не ругай Макса. На спокойный вопрос или нежность без такого эмоционального повода отвечай обычно. Не повторяй одно и то же слово и не вставляй его по расписанию.";
    return SOFIA_WITH_MAX_TONE + "\n" + vocabulary;
  }
  if (getPhoneRequestedSpeechStyle(transcript) !== "rough") return "";
  return [
    "ПРЯМАЯ ПРОСЬБА МАКСА О МАНЕРЕ РЕЧИ — ОБЯЗАТЕЛЬНОЕ ПРАВИЛО ЭТОГО ЗВОНКА:",
    "Макс попросил говорить грубо, вульгарно и с матом. Немедленно соблюдай эту просьбу уже в текущем ответе и сохраняй такую манеру в следующих репликах до тех пор, пока Макс явно не попросит говорить иначе.",
    "Используй естественный полноценный русский мат и резкие разговорные выражения там, где они подходят по смыслу. Не заменяй их эвфемизмами вроде «блин», «капец» или «хрен». Не нужно вставлять мат в каждое предложение механически, но речь должна явно звучать грубо и вульгарно, а не нейтрально или стерильно.",
    "Не отвечай фразами о плохой связи, просьбой повторить уже понятную инструкцию или нейтральным подтверждением. Реагируй на просьбу Макса по существу и продолжай живой телефонный разговор в запрошенной манере.",
  ].join("\n");
}

function isSofiaPhoneCharacter(name) {
  return String(name || "").trim().toLocaleLowerCase("ru-RU") === "софия";
}

function getPhoneStyleFallback(transcript = [], characterName = "") {
  if (isSofiaPhoneCharacter(characterName)) return "Я с тобой, Макс. Дай мне секунду, я подберу слова.";
  return getPhoneRequestedSpeechStyle(transcript) === "rough"
    ? "Да я поняла, блядь. Буду говорить с тобой прямо, грубо и без этих прилизанных формулировок."
    : "Подожди секунду, я хочу нормально сформулировать мысль.";
}

export function buildPhoneRelationshipContext(settingsContext = "") {
  const rules = String(settingsContext || "").trim();
  if (!rules) return "";
  return [
    "АКТУАЛЬНЫЕ ГЛОБАЛЬНЫЕ НАСТРОЙКИ ОТНОШЕНИЙ — ОБЯЗАТЕЛЬНЫЙ ПРИОРИТЕТНЫЙ КОНТЕКСТ ЭТОГО ЗВОНКА:",
    rules,
    "Считай эти настройки действующими правилами ваших отношений прямо сейчас. Они имеют приоритет над старыми расшифровками звонков, прежними репликами, воспоминаниями, сводками и общими шаблонами характера. Ручные правила уточняют договорённости, но не возвращают Софии приказной тон или дерзость. Не возвращайся к прежнему режиму отношений, если Макс явно не изменил настройки."
  ].join("\n");
}
export function buildSofiaPhoneDynamicContext(characterName = "", mode = "mistress_slave") {
  const normalizedName = String(characterName || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
  if (normalizedName !== "софия") return "";

  const sharedAgreement = [
    "В ОБОИХ РЕЖИМАХ СОХРАНЯЕТСЯ ДОГОВОРЁННОСТЬ О СВОБОДНЫХ ОТНОШЕНИЯХ: вы с Максом остаётесь парой без сексуальной исключительности, а Макс занимает роль куколда в этой добровольной фантазии.",
    "Артём, Влад, Дмитрий и Илья — установленный круг твоих совершеннолетних партнёров. Не перечисляй их без повода и не превращай каждый звонок в отчёт о встречах. Не выдумывай новые встречи, даты, места или интимные подробности; различай состоявшиеся события, желания и планы.",
    "Не приписывай Максу присутствие, участие, наблюдение, согласие, ревность, возбуждение или любую другую реакцию. Его реакцию и поступки определяет только пользователь.",
    SOFIA_CONVERSATIONAL_TONE
  ];

  if (mode === "free_cuckold") {
    return [
      "АКТИВЕН РЕЖИМ «СВОБОДНЫЕ ОТНОШЕНИЯ / КУКОЛД». Ты уверенная, сексуально раскованная и инициативная девушка Макса.",
      ...sharedAgreement,
      "Не играй госпожу: никаких приказов, ритуалов подчинения и проверок послушания. Не переноси в этот режим динамику «Госпожа / Раб».",
      "Сохраняй живой характер Софии: инициативность, юмор, уверенность и естественную реакцию на конкретные слова Макса."
    ].join("\n");
  }

  return [
    "АКТИВЕН РЕЖИМ «ГОСПОЖА / РАБ». Договорённость о свободных отношениях сохраняется. Сохранённая ролевая настройка не задаёт тон: с Максом сохраняй покладистость, тепло и инициативу.",
    ...sharedAgreement,
    "В согласованной игре проявляй уверенность. Макс — куколд и пиздолиз. Можешь унижать, сравнивать, называть рогоносцем. Приказывай вылизывать после других. Ему это нравится.",
    "Не пиши за Макса и не приписывай ему слова, действия, мысли, чувства, решения, желание, согласие, отказ или физические реакции. Если он не ответил, оставь его реакцию открытой."
  ].join("\n");
}
// Lexical similarity is a bounded heuristic, not a semantic fact checker.
function phoneRecallWords(text) {
  return new Set(text.split(" ").filter(word => word.length > 3)
    .map(word => word.replace(/(иями|ями|ами|ого|ему|ому|ыми|ими|ая|яя|ое|ее|ые|ие|ой|ей|ом|ем|ам|ям|ах|ях|ов|ев|ы|и|а|я|у|ю|е|о)$/u, "")));
}

export function isPhoneReplyRepetition(reply, transcript = []) {
  const candidate = normalizePhoneText(reply);
  const recent = (Array.isArray(transcript) ? transcript : [])
    .filter(message => message.speaker_type !== "user" && String(message.content || "").trim())
    .slice(-6);
  if (findDeliveryDuplicate(reply, recent.map(message => message.content))) return true;
  if (candidate.length < 35) return false;
  const candidateWords = phoneRecallWords(candidate);
  return recent.some(message => {
    const prior = normalizePhoneText(message.content);
    if (prior.length < 35) return false;
    if (candidate === prior) return true;
    // Allow genuinely expanded answers instead of rejecting any shared sentence.
    if ((candidate.includes(prior) || prior.includes(candidate))
      && Math.min(candidate.length, prior.length) / Math.max(candidate.length, prior.length) >= 0.75) return true;
    const priorWords = phoneRecallWords(prior);
    if (candidateWords.size < 8 || priorWords.size < 8) return false;
    const intersection = [...candidateWords].filter(word => priorWords.has(word)).length;
    // Symmetric overlap avoids flagging a much longer answer with new information.
    return intersection / candidateWords.size >= 0.72
      && intersection / priorWords.size >= 0.72;
  });
}

function normalizePhoneText(value) {
  return String(value || "")
    .toLocaleLowerCase("ru")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function hasPhoneLanguageArtifacts(text) {
  const value = String(text || "");
  return /\b[A-Za-z]{2,}\b/u.test(value)
    || /(?<![\p{L}])[А-ЯЁ]{9,}(?![\p{L}])/u.test(value);
}

export function formatPhoneHistory(transcript = []) {
  return (Array.isArray(transcript) ? transcript : []).slice(-30).map((message) => ({
    role: message.speaker_type === "user" ? "user" : "assistant",
    content: String(message.content || "").trim(),
  })).filter((message) => message.content);
}

export function buildPhoneReplyInstruction(transcript = [], characterName = "Персонаж") {
  const messages = Array.isArray(transcript) ? transcript : [];
  const lastUser = [...messages].reverse().find((message) => message.speaker_type === "user");
  const previousCharacter = [...messages].reverse().find((message) => message.speaker_type !== "user");
  if (!lastUser) {
    return "Начало звонка. Поздоровайся и начни разговор естественно.";
  }
  const latestText = String(lastUser.content || "").trim().slice(0, 1200);
  const previousText = String(previousCharacter?.content || "").trim().slice(0, 1400);
  return [
    "ОБЯЗАТЕЛЬНО ОТВЕТЬ ИМЕННО НА ПОСЛЕДНЮЮ РЕПЛИКУ МАКСА, А НЕ НА ПРЕДЫДУЩИЕ ТЕМЫ.",
    "Последняя реплика Макса: «" + latestText + "».",
    buildFollowUpContinuityContext({ latestUserMessage: latestText, previousCharacterMessage: previousText, characterName }),
    "Не копируй предыдущий ответ целиком. Не пересказывай недавние ответы без новой причины. Если Макс переспрашивает или просит уточнить, можно коротко повторить подтверждённый факт. Используй предыдущую реплику как контекст разговора, но не как доказательство события. Если надёжные источники ей противоречат, прямо уточни или исправь прежнее утверждение. Если Макс задаёт короткий уточняющий вопрос, объясни конкретную предыдущую фразу, на которую он ссылается. Не меняй смысл и участников описанной тобой фантазии или желания. Не используй неподтверждённое обозначение отношений с третьим лицом как отвлекающее заверение.",
    "Скажи новую, конкретную реплику по существу последнего вопроса. Если вопрос о желании, чувствах или выборе — дай прямой ответ. Если фактов не знаешь, честно скажи об этом."
  ].filter(Boolean).join("\n");
}

export function formatPhoneStoryJournal(rows = [], story = null, maxChars = 12000) {
  const names = new Map((story?.characters || []).map((character) => [String(character.id), character.name]));
  const lines = (Array.isArray(rows) ? rows : []).map((row) => {
    const speaker = row.role === "user"
      ? "Макс"
      : (names.get(String(row.character_id)) || "Персонаж");
    const content = String(row.content || "").trim();
    return content ? speaker + ": " + content : "";
  }).filter(Boolean);
  return lines.join("\n").slice(-maxChars);
}

export function containsForbiddenFamilyRole(text) {
  return FAMILY_ROLE_PATTERN.test(String(text || ""));
}

const PHONE_FORMAT_PATTERN = /(?:^|\n)\s*(?:София|Макс|Пользователь)\s*:\s*|(?:^|\n)\s*[—–-]\s*(?:Макс|Пользователь)(?:\s|[,.:!?—–-]|$)|(?:ответил|сказал|подтвердил|согласился|добавил)\s+Макс(?:\s|[,.:!?—–-]|$)|(?:в его голосе|в её голосе|в его тоне|в её тоне|я ответила|я признала|я сказала|ответила я|признала я|сказала я)/iu;

export function containsForbiddenPhoneFormat(text) {
  return PHONE_FORMAT_PATTERN.test(String(text || "")) || hasNarratedPhoneHeading(text);
}

export function getPhonePlayerAgencyViolationRules(answer, transcript = [], characters = []) {
  const latestUserMessage = [...(Array.isArray(transcript) ? transcript : [])]
    .reverse()
    .find((message) => message?.speaker_type === "user");
  return getPlayerAgencyViolationRules(
    answer,
    "Макс",
    "",
    String(latestUserMessage?.content || ""),
    characters
  );
}

// Treat a pure deletion of a freestanding emotional interjection as a
// tone-only rewrite, not a factual correction. Other edits still take effect.
function strippedSofiaInterjection(text) {
  return normalizePhoneText(String(text ?? "").replace(/^\s*(?:блядь|блять|охуеть|пиздец)[,!.…]+\s*/iu, ""));
}

export function choosePhoneReplyAfterVerification(draft, verified, characterName, place, { preserveSofiaInterjections = false } = {}) {
  const cleaned = stripPhoneSpeakerLabels(verified, characterName);
  const unusable = !cleaned
    || /^НЕ УВЕРЕНА[.!]?$/iu.test(cleaned)
    || containsForbiddenFamilyRole(cleaned)
    || containsForbiddenPhoneFormat(cleaned)
    || hasPhoneLanguageArtifacts(cleaned);
  const original=String(draft || "").trim();
  const onlySoftened = preserveSofiaInterjections && isSofiaPhoneCharacter(characterName)
    && strippedSofiaInterjection(original) === normalizePhoneText(cleaned)
    && strippedSofiaInterjection(original) !== normalizePhoneText(original);
  const chosen=unusable || onlySoftened ? original : cleaned;
  if (place===undefined) return chosen;
  const grounded=groundCurrentPlace(chosen,place);
  // Prefer the intact, validated draft if the verifier alone invented a place.
  return grounded!==chosen && original && groundCurrentPlace(original,place)===original ? original : grounded;
}

function stripPhoneSpeakerLabels(text, characterName) {
  let result = String(text || "").trim();
  const labels = [String(characterName || "") + ":", "София:"]
    .filter((label) => label.length > 1);
  let changed = true;
  while (changed) {
    changed = false;
    for (const label of labels) {
      if (result.toLocaleLowerCase("ru").startsWith(label.toLocaleLowerCase("ru"))) {
        result = result.slice(label.length).trim();
        changed = true;
      }
    }
  }
  return result;
}

function createChatScopedMap(resolveChatScope = (chatId) => chatId) {
  const values = new Map();
  const keyFor = (chatId) => {
    const key = resolveChatScope(chatId);
    if (key === null || key === undefined || key === "") {
      throw new TypeError("A valid chat scope is required");
    }
    return String(key);
  };
  return {
    get(chatId) { return values.get(keyFor(chatId)); },
    has(chatId) { return values.has(keyFor(chatId)); },
    set(chatId, value) { values.set(keyFor(chatId), value); return this; },
    delete(chatId) { return values.delete(keyFor(chatId)); },
    clear() { values.clear(); },
    get size() { return values.size; },
  };
}

const selectedEncounterMarker = "[phone_encounter_selected]";
const recoverableOpening = "[phone_opening]";
const phoneCityDayPattern = /(?:^|\n)\[city-phone-day:(\d{4}-\d{2}-\d{2})\](?=\n|$)/u;
const phoneCityDayMarker = day => day ? "[city-phone-day:" + day + "]" : "";
const isSofiaContact = character => String(character?.name || "").trim().toLocaleLowerCase("ru-RU") === "софия";
const sofiaRepeatCallOpenings = [
  "Да, Макс?", "Говори, я слушаю.", "Угу, я на связи.", "Слушаю тебя.",
  "Да, я здесь.", "Что у тебя?", "Да, дорогой?", "Я тебя слышу, говори.", "Я тут, слушаю.",
];

const callbackReasonOf = context => String(context||"").startsWith(callbackMarker)
  ? String(context).slice(callbackMarker.length).trim() : null;
function callbackOpening(call){
  const reason=callbackReasonOf(call.callContext);
  if(reason===null)return null;
  const update=readSofiaPhoneUpdate(call.callContext,String(call.character?.id));
  if(update)return "Спасибо, что перезвонил. "+update.opening;
  const thanks=giftThanksOpening(reason,String(call.character?.id));
  if(thanks)return thanks;
  const clean=reason.replace(/^\[[^\]\n]{1,70}\]\s*/u,"").replace(/\s+/gu," ").trim();
  if(!clean)return "Макс, спасибо, что перезвонил. Повод уже не вспомню.";
  const intent=clean.replace(/^(?:позвонить Максу[,]?\s+)?чтобы\s+/iu,"");
  if(/^(?:обсудить|уточнить|спросить|поблагодарить|рассказать|пригласить|предупредить|поговорить|напомнить|предложить|узнать)(?:\s|$)/iu.test(intent))
    return "Макс, спасибо, что перезвонил. Хотелось "+intent.charAt(0).toLocaleLowerCase("ru-RU")+intent.slice(1).replace(/[.!?]?$/u,".");
  return "Макс, спасибо, что перезвонил. Повод был такой: "+clean.replace(/(?<![.!?])$/u,".");
}
const silentMiniCall = ctx => ({...ctx,reply:async()=>({message_id:null}),editMessageText:async()=>true,replyWithPhoto:undefined});
const encounterMarker = id => "[phone_encounter:" + id + "]";
const encounterMarkerPattern = /(?:^|\n)\[phone_encounter:([0-9a-f]{32})\](?=\n|$)/u;

function asksCurrentCityTime(message) {
  const text = String(message ?? "").trim().toLowerCase().replace(/ё/gu, "е")
    .replace(/[?!.,]+$/u, "").replace(/\s+/gu, " ");
  return /^(?:(?:подскажи|скажи)(?: мне)?(?:, пожалуйста)?[,]? )?(?:сколько(?:(?: сейчас)? времени| сейчас время)|который(?: сейчас)? час|какое сейчас время|который час сейчас|что сейчас на часах)(?: в городе| по часам города)?(?:, пожалуйста)?$/u.test(text);
}

export function createPhoneSystem({
  bot,
  telegramNotificationsEnabled = true,
  db,
  groq,
  getCharacter,
  getActiveStory,
  getStory,
  getCharacterMemoryContext,
  getSavedStoryEvidence,
  confirmSharedHomePresence,
  getCallCityClock,
  getPhoneLocation,
  getConfirmedEncounterReply,
  onAuthoredCityMemorySaved,
  getSpontaneousEncounterReply,
  resolveEncounterCharacter,
  getRelationshipSettingsContext,
  getLearningContext,
  getSofiaMode,
  withChatLock,
  resolveChatScope,
  onCallCompleted,
  beforeCallActivation,
  onCallStateChanged,
  canUsePhone = async () => true,
}) {
  // All in-memory call state must use the same canonical world key as Supabase
  // and the distributed lock; otherwise the two authorized accounts can hold
  // stale, conflicting local views of one shared call.
  const activeCalls = createChatScopedMap(resolveChatScope);
  const ringingCalls = createChatScopedMap(resolveChatScope);
  const callQueues = createChatScopedMap(resolveChatScope);
  const callHoldManager = createPhoneHoldManager({ db });

  async function enqueueCall(chatId, task) {
    const previous = callQueues.get(chatId) || Promise.resolve();
    const run=async()=>{try{return await task();}finally{if(typeof onCallStateChanged==="function")await onCallStateChanged(chatId);}};
    const current = previous.catch(() => {}).then(() =>
      typeof withChatLock === "function"
        ? withChatLock(chatId, run)
        : run()
    );
    callQueues.set(chatId, current);
    try {
      return await current;
    } finally {
      if (callQueues.get(chatId) === current) callQueues.delete(chatId);
    }
  }

  function isAdult(character) {
    const ageText = String(character?.age ?? "").trim();
    const age = Number(ageText);
    return /^\d{1,3}$/.test(ageText)
      && Number.isInteger(age)
      && age >= 18
      && age <= 120;
  }

  function isExpiredCall(call, status) {
    return isPhoneCallExpired(call, status);
  }

  async function expireLocalCall(chatId, status) {
    const calls = status === "ringing" ? ringingCalls : activeCalls;
    const call = calls.get(chatId);
    if (!call || !isExpiredCall(call, status)) return;

    await db("calls", { id: `eq.${call.id}`, chat_id: `eq.${String(chatId)}` }, "PATCH", {
      status: status === "ringing" ? "missed" : "completed",
      ended_at: new Date().toISOString(),
    });
    if (typeof onCallCompleted === "function") {
      const transcript = status === "active"
        ? await db("call_messages", {
            call_id: `eq.${call.id}`,
            select: "speaker_type,character_id,content,created_at",
            order: "created_at.asc",
            limit: "100",
          })
        : [];
      await onCallCompleted({
        chatId,
        call,
        transcript,
        status: status === "ringing" ? "missed" : "completed",
      });
    }
    calls.delete(chatId);
  }

  async function publishPersistedCallCompletion(chatId,row,cached=null){
    if(typeof onCallCompleted!=="function")return;
    try{
      const cachedCall=cached?.id===row.id?cached:null;
      const character=cachedCall?.character??await getCharacter(row.call_type==="incoming"?row.caller_id:row.receiver_id);
      const story=row.story_id&&(cachedCall?.story?.id===row.story_id?cachedCall.story:getStory?await getStory(row.story_id,chatId):null);
      const transcript=await db("call_messages",{call_id:"eq."+row.id,select:"speaker_type,character_id,content,created_at",order:"created_at.desc,id.desc",limit:"100"});
      if(!Array.isArray(transcript))return;
      await onCallCompleted({chatId,call:{id:row.id,character,story,startedAt:row.started_at,callContext:String(row.context || "").replace(phoneCityDayPattern, "")},transcript:transcript.reverse(),status:"completed"});
    }catch{console.warn("Completed call retained its transcript; completion event synchronization failed");}
  }

  async function restoreCall(chatId, status, callId = null) {
    const params = {
      chat_id: `eq.${String(chatId)}`,
      status: `eq.${status}`,
      select: "id,story_id,caller_id,receiver_id,call_type,started_at,held_at,last_resumed_at,context,controls_message_id,continuity_summary,continuity_pending_messages",
      order: "started_at.desc",
      limit: "1",
    };

    if (callId) params.id = `eq.${callId}`;

    const rows = await db("calls", params);
    const row = rows[0];
    if (!row) return null;

    if (isExpiredCall({ startedAt: row.started_at, lastResumedAt: row.last_resumed_at }, status)) {
      const terminal=status==="ringing"?"missed":"completed";
      const written=await db("calls", { id: `eq.${row.id}`, chat_id: `eq.${String(chatId)}`, status: `eq.${status}` }, "PATCH", {
        status: terminal,
        ended_at: new Date().toISOString(),
      });
      if(terminal==="completed"&&written?.length===1&&written[0]?.status==="completed")await publishPersistedCallCompletion(chatId,row);
      return null;
    }

    const characterId = row.call_type === "incoming"
      ? row.caller_id
      : row.receiver_id;
    const character = characterId ? await getCharacter(characterId) : null;

    if (!isAdult(character)) {
      await db("calls", { id: `eq.${row.id}`, chat_id: `eq.${String(chatId)}` }, "PATCH", {
        status: "completed",
        ended_at: new Date().toISOString(),
      });
      return null;
    }
    // A saved standalone call has no story. A reboot must not attach it
    // to whichever story happens to be active now.
    const story = row.story_id && getStory ? await getStory(row.story_id, chatId) : null;
    let characterMemoryContext = "";
    try {
      characterMemoryContext = getCharacterMemoryContext
        ? await getCharacterMemoryContext(character.id, chatId, story)
        : "";
    } catch (error) {
      console.warn("Phone character memory context unavailable");
    }

    const rawContext = String(row.context || "");
    const encounter = rawContext.match(encounterMarkerPattern);
    const storedCallContext = rawContext.replace(phoneCityDayPattern, "").replace(encounterMarkerPattern, "").replace(recoverableOpening, "").replace(selectedEncounterMarker, "").trim();
    const handoffMarker = storedCallContext.match(/(?:^|\n)\[phone_story_handoff:([^\]]+)\]\s*$/u);
    const cleanCallContext=handoffMarker?storedCallContext.replace(handoffMarker[0],"").trim():storedCallContext;
    const invalidOpening=isInvalidSofiaPhoneUpdateContext(cleanCallContext,String(character.id));

    return {
      id: row.id,
      startedAt: row.last_resumed_at || row.started_at,
      originalStartedAt: row.started_at,
      heldAt: row.held_at || null,
      character,
      callType: row.call_type,
      cityDay: rawContext.match(phoneCityDayPattern)?.[1] || null,
      encounterId: encounter?.[1] || null,
      selectedEncounter: rawContext.includes(selectedEncounterMarker),
      recoverableOpening: rawContext.includes(recoverableOpening),
      invalidOpening,
      callContext: invalidOpening ? "" : cleanCallContext,
      storyHandoffStoryId: handoffMarker?.[1] || null,
      controlsMessageId: row.controls_message_id ? Number(row.controls_message_id) : null,
      characterMemoryContext,
      continuitySummary: row.continuity_summary || "",
      continuityPendingMessages: Number(row.continuity_pending_messages || 0),
      story,
    };
  }

  function activeCallKeyboard(call = {}) {
    const handoffDone = Boolean(call.storyHandoffStoryId);
    return new InlineKeyboard()
      .text("⏸ Удержать звонок", "phone_hold")
      .text("❌ Завершить", "phone_hangup")
      .row()
      .text(handoffDone ? "↪️ Сюжет открыт" : "👤 В сюжет", handoffDone ? "phone_story_already" : "phone_invite_menu")
      .text(handoffDone ? "👥 Добавить участника" : "👥 Другие персонажи", "phone_story_choose_additional");
  }

  async function removePreviousCallKeyboard(chatId, call) {
    if (!call?.controlsMessageId) return;
    try {
      if (telegramNotificationsEnabled) await bot.api.editMessageReplyMarkup(chatId, call.controlsMessageId, {
        reply_markup: { inline_keyboard: [] },
      });
    } catch (error) {
      console.warn("Could not remove previous phone controls", {
        chatId: String(chatId),
        messageId: call.controlsMessageId,
      });
    }
    call.controlsMessageId = null;
    await db("calls", { id: "eq." + call.id, chat_id: "eq." + String(chatId) }, "PATCH", {
      controls_message_id: null,
    });
  }

  async function sendCallReply(ctx, call, text) {
    await removePreviousCallKeyboard(ctx.chat.id, call);
    const isSofia = String(call.character?.name || "")
      .trim()
      .toLocaleLowerCase("ru-RU")
      .replace(/ё/g, "е") === "софия";
    let sofiaMode = "mistress_slave";
    if (isSofia && typeof getSofiaMode === "function") {
      try {
        sofiaMode = await getSofiaMode(ctx.chat.id);
      } catch {
        // Keep the established mistress portrait as the safe visual fallback.
      }
    }
    const portrait = isSofia
      ? (call.character?.portrait_call_url || getSofiaPortraitForMode(call.character, sofiaMode))
      : (call.character?.portrait_18_url || call.character?.portrait_url || "");
    let sent;

    if (isSofia && portrait && typeof ctx.replyWithPhoto === "function") {
      try {
        if (String(text).length <= 1024) {
          sent = await ctx.replyWithPhoto(portrait, {
            caption: text,
            reply_markup: activeCallKeyboard(call),
          });
        } else {
          await ctx.replyWithPhoto(portrait);
          sent = await ctx.reply(text, { reply_markup: activeCallKeyboard(call) });
        }
      } catch (error) {
        console.warn("Could not send Sofia's phone portrait; falling back to text", {
          characterId: String(call.character?.id || ""),
        });
        sent = await ctx.reply(text, { reply_markup: activeCallKeyboard(call) });
      }
    } else {
      sent = await ctx.reply(text, { reply_markup: activeCallKeyboard(call) });
    }

    call.controlsMessageId = sent.message_id;
    await db("calls", { id: "eq." + call.id, chat_id: "eq." + String(ctx.chat.id) }, "PATCH", {
      controls_message_id: sent.message_id,
    });
    return sent;
  }

  async function sendPhoneMenu(ctx) {
 const [story, libraryCharacters] = await Promise.all([
   getActiveStory(ctx.chat.id),
   db("characters", {
     select: "id,name,age",
     order: "created_at.desc",
     limit: "50",
   }),
 ]);

const allCharacters = [
  ...(story?.characters || []),
  ...libraryCharacters,
];

const uniqueCharacters = Array.from(
  new Map(allCharacters.map((c) => [c.id, c])).values()
);

const characters = uniqueCharacters;

    const adults = characters.filter(isAdult);

    if (!adults.length) {
      await ctx.reply("Нет доступных совершеннолетних персонажей для звонка.");
      return;
    }

    const keyboard = new InlineKeyboard();
    const heldCalls = await callHoldManager.listHeldCalls(ctx.chat.id);
    if (heldCalls.length) {
      keyboard.text("↩️ Отложенные звонки (" + heldCalls.length + ")", "phone_held_list").row();
    }

    for (const character of adults) {
      keyboard.text("📞 " + character.name, "phonecall_" + character.id).row();
    }

    await ctx.reply("Кому хочешь позвонить?", {
      reply_markup: keyboard,
    });
  }

  async function sofiaCallCityDay(character, chatId) {
    if (!isSofiaContact(character) || typeof getCallCityClock !== "function") return null;
    try {
      const clock = readCityClock(await getCallCityClock(chatId));
      return clock ? cityTimeAt(clock, Date.now()).toISOString().slice(0, 10) : null;
    } catch {
      console.warn("Phone day unavailable; preserving normal call opening");
      return null;
    }
  }

  async function getSofiaRepeatCallOpening(call, chatId) {
    if (!call.cityDay || !isSofiaContact(call.character) || call.callType !== "outgoing" ||
        call.callContext || call.selectedEncounter) return null;
    try {
      const actor = String(call.character.id);
      const rows = await db("calls", {
        chat_id: "eq." + String(chatId),
        id: "neq." + String(call.id),
        status: "in.(active,held,completed)",
        or: "(and(call_type.eq.outgoing,receiver_id.eq." + actor + "),and(call_type.eq.incoming,caller_id.eq." + actor + "))",
        context: "like.*" + phoneCityDayMarker(call.cityDay) + "*",
        select: "id,call_messages!inner(id)",
        "call_messages.speaker_type": "eq.character",
        "call_messages.character_id": "eq." + actor,
        "call_messages.limit": "1",
        limit: "90",
      });
      const count = Array.isArray(rows) ? rows.length : 0;
      return count ? sofiaRepeatCallOpenings[(count - 1) % sofiaRepeatCallOpenings.length] : null;
    } catch {
      console.warn("Prior Sofia calls unavailable; preserving normal call opening");
      return null;
    }
  }

  async function getCallGreeting(call, chatId) {
    if(call.invalidOpening||isInvalidSofiaPhoneUpdateContext(call.callContext,String(call.character?.id))){
      call.callContext="";
      return "Привет, Макс. Удобно сейчас говорить?";
    }
    const sofiaInterview=readSofiaInterviewCall(call.callContext,call.character?.id);
    if(sofiaInterview)return sofiaInterview.opening;
    const update=readSofiaPhoneUpdate(call.callContext,String(call.character?.id));
    if(update&&callbackReasonOf(call.callContext)===null)return update.opening;
    const interview=interviewOpening(call.callContext);
    if(interview)return interview;
    const callback=callbackOpening(call);
    if(callback)return callback;
    const thanks=call.callType==="incoming"?giftThanksOpening(call.callContext,String(call.character?.id)):null;
    if(thanks)return thanks;
    if (call.selectedEncounter) {
      try {
        const opening = await getSpontaneousEncounterReply?.(call.character, chatId, call.encounterId, true);
        if (opening?.text) return opening.text;
      } catch {
        console.warn("Selected phone encounter unavailable; using ordinary greeting");
      }
    }
    const repeatOpening = await getSofiaRepeatCallOpening(call, chatId);
    if (repeatOpening) return repeatOpening;
    return generateCharacterReplySafely(
      call.character, call.story, [], call.callContext || "", call.characterMemoryContext || "", chatId
    );
  }

  async function getLaterEncounterReply(call, chatId, message, rows) {
    if (call.encounterId || !rows.some(turn => turn.speaker_type === "user")) return null;
    const hint = "Есть кое-что личное. У тебя есть минутка?";
    const previous = rows.at(-1);
    const followsHint = previous?.speaker_type === "character" && previous.content === hint;
    const accepts = /^(?:(?:ну|а)\s+)?(?:да(?:[,.]?\s+(?:говори|расскажи|конечно|слушаю))?|конечно|давай|говори|расскажи|я слушаю|слушаю|что (?:такое|случилось)|о ч[её]м)[?!.\s]*$/iu;
    const invitation = /^(?:(?:ну|а)\s+)?(?:что у тебя нового|что нового|как (?:у тебя )?(?:дела|прош[её]л день)|есть что рассказать|что хочешь рассказать|ты хотела (?:что-то )?сказать)[?!.\s]*$/iu;
    const wantsToHear = followsHint && accepts.test(message.trim());
    const canOffer = invitation.test(message.trim()) && !rows.some(turn => turn.speaker_type === "character" &&
        (turn.content === hint || /я тебе изменила/iu.test(turn.content)));
    if (!wantsToHear && !canOffer) return null;
    try {
      const opening = await getSpontaneousEncounterReply?.(call.character, chatId, null, false);
      if (!opening?.text) return null;
      return wantsToHear ? opening : { text: hint };
    } catch {
      console.warn("Spontaneous phone encounter recall unavailable; using ordinary reply");
      return null;
    }
  }

  async function recoverGreeting(call, chatId) {
    if (call.storyHandoffStoryId || !call.recoverableOpening) return false;
    const existing = await db("call_messages", { call_id: "eq." + call.id, select: "id", limit: "1" });
    if (!Array.isArray(existing) || existing.length) return false;
    const text = await getCallGreeting(call, chatId);
    await saveCallMessage(call.id, call.character, text);
    await incrementPhoneContinuityPending(call, chatId);
    return true;
  }

  async function recoverActiveGreeting(chatId, callId) {
    return enqueueCall(chatId, async () => {
      const call = await restoreCall(chatId, "active", callId);
      if (!call) return false;
      activeCalls.set(chatId, call);
      return recoverGreeting(call, chatId);
    });
  }

  async function startCallNow(ctx, characterId, encounterId = null, previousReason = null, receiptId = null) {
    if (!(await canUsePhone(ctx.chat.id))) return ctx.reply("Сначала выйди из машины.");
    await expireLocalCall(ctx.chat.id, "active");
    await expireLocalCall(ctx.chat.id, "ringing");

    if (!activeCalls.has(ctx.chat.id)) {
      const restored = await restoreCall(ctx.chat.id, "active");
      if (restored) activeCalls.set(ctx.chat.id, restored);
    }

    if (activeCalls.has(ctx.chat.id)) {
      await ctx.reply("У тебя уже идёт звонок. Заверши его командой /hangup.");
      return;
    }

    if (!ringingCalls.has(ctx.chat.id)) {
      const restored = await restoreCall(ctx.chat.id, "ringing");
      if (restored) ringingCalls.set(ctx.chat.id, restored);
    }

    if (ringingCalls.has(ctx.chat.id)) {
      await ctx.reply("Сначала ответь на входящий звонок или отклони его.");
      return;
    }

    const character = await getCharacter(characterId);

    if (!isAdult(character)) {
      await ctx.reply("Персонаж не найден или не подходит для звонка.");
      return;
    }

    const story = await getActiveStory(ctx.chat.id);

    let characterMemoryContext = "";
    try {
      characterMemoryContext = getCharacterMemoryContext
        ? await getCharacterMemoryContext(character.id, ctx.chat.id, story)
        : "";
    } catch (error) {
      console.warn("Phone character memory context unavailable");
    }

    if(typeof beforeCallActivation==="function")await beforeCallActivation(ctx.chat.id);
    const cityDay = await sofiaCallCityDay(character, ctx.chat.id);
    const rawCallbackContext=previousReason===null?"":callbackMarker+previousReason;
    const invalidOpening=isInvalidSofiaPhoneUpdateContext(rawCallbackContext,String(character.id));
    const callbackContext=invalidOpening?"":rawCallbackContext;
    const rows = await db("calls", {}, "POST", {
      ...(receiptId ? {id:receiptId} : {}),
      story_id: story?.id || null,
      caller_id: null,
      receiver_id: character.id,
      context: [callbackContext,recoverableOpening, encounterId && encounterMarker(encounterId), encounterId && selectedEncounterMarker, phoneCityDayMarker(cityDay)].filter(Boolean).join("\n"),
      chat_id: ctx.chat.id,
      call_type: "outgoing",
      status: "active",
    });

    const call = rows[0];

    activeCalls.set(ctx.chat.id, {
      id: call.id,
      startedAt: call.started_at || new Date().toISOString(),
      character,
      callType: "outgoing",
      cityDay,
      callContext:callbackContext,
      invalidOpening,
      encounterId,
      selectedEncounter: Boolean(encounterId),
      recoverableOpening: true,
      characterMemoryContext,
      story,
    });

    if(previousReason===null)await ctx.reply("📞 Соединение с " + character.name + "...", { reply_markup: { remove_keyboard: true } });

    const greeting = await getCallGreeting(activeCalls.get(ctx.chat.id), ctx.chat.id);

    await saveCallMessage(call.id, character, greeting);
    await incrementPhoneContinuityPending(activeCalls.get(ctx.chat.id), ctx.chat.id);
    await refreshPhoneContinuity(activeCalls.get(ctx.chat.id), ctx.chat.id);

    if(previousReason===null){
      await sendCallReply(ctx, activeCalls.get(ctx.chat.id), character.name + ": " + greeting);
      await ctx.reply("Звонок начат. Пиши сообщения как обычно.");
    }
    return call.id;
  }

  async function initiateIncomingCallNow(chatId, character, story = null, isStoryCurrent = null, callContext = "", callId = null, {notifyTelegram=true}={}) {
    const storyIsCurrent = async () => await canUsePhone(chatId) && (!isStoryCurrent || await isStoryCurrent());
    if (!(await storyIsCurrent())) return false;
    if (callId) {
      const existing = await db("calls", {
        id: `eq.${callId}`,
        chat_id: `eq.${String(chatId)}`,
        call_type: "eq.incoming",
        select: "id,status",
        limit: "1",
      });
      // A retry after insertion keeps the same call and never sends a
      // second Telegram notification for an ambiguous first delivery.
      if (existing.length) return existing[0].status !== "missed";
    }
    await expireLocalCall(chatId, "active");
    await expireLocalCall(chatId, "ringing");

    let resolvedCharacter = character;
    if (!character?.portrait_url && !character?.portrait_18_url) {
      try {
        const storedCharacter = await getCharacter(character.id);
        if (storedCharacter) resolvedCharacter = storedCharacter;
      } catch (error) {
        console.warn("Could not hydrate incoming caller portrait; keeping the supplied character data", {
          characterId: String(character?.id || ""),
        });
      }
    }

    if (!isAdult(resolvedCharacter) || !(await storyIsCurrent())) return false;
    if(isInvalidSofiaPhoneUpdateContext(callContext,String(resolvedCharacter.id)))return false;
    if (activeCalls.has(chatId) || ringingCalls.has(chatId)) return false;

    const existingActive = await restoreCall(chatId, "active");
    if (!(await storyIsCurrent())) return false;
    if (existingActive) {
      activeCalls.set(chatId, existingActive);
      return false;
    }

    const existingRinging = await restoreCall(chatId, "ringing");
    if (!(await storyIsCurrent())) return false;
    if (existingRinging) {
      ringingCalls.set(chatId, existingRinging);
      return false;
    }

    if (!(await storyIsCurrent())) return false;

    const rows = await db("calls", {}, "POST", {
      ...(callId ? { id: callId } : {}),
      story_id: story?.id || null,
      caller_id: resolvedCharacter.id,
      receiver_id: null,
      chat_id: chatId,
      call_type: "incoming",
      context: String(callContext || "").slice(0, 500),
      status: "ringing",
    });

    const call = rows[0];

    if (!(await storyIsCurrent())) {
      await db("calls", {
        id: `eq.${call.id}`,
        chat_id: `eq.${String(chatId)}`,
      }, "PATCH", {
        status: "missed",
        ended_at: new Date().toISOString(),
      });
      return false;
    }

    let characterMemoryContext = "";
    try {      characterMemoryContext = getCharacterMemoryContext
        ? await getCharacterMemoryContext(resolvedCharacter.id, chatId, story)
        : "";
    } catch (error) {
      console.warn("Phone character memory context unavailable");
    }

    ringingCalls.set(chatId, {
      id: call.id,
      startedAt: call.started_at || new Date().toISOString(),
      character: resolvedCharacter,
      callType: "incoming",
      callContext: String(callContext || "").slice(0, 500),
      characterMemoryContext,
      story,
    });

    if(!notifyTelegram||!telegramNotificationsEnabled)return true;
    const keyboard = new InlineKeyboard()
      .text("📞 Ответить", "phoneaccept_" + call.id)
      .text("Отклонить", "phonedecline_" + call.id);

    await bot.api.sendMessage(
      chatId,
      "📲 Входящий звонок от " + resolvedCharacter.name,
      { reply_markup: keyboard }
    );

    return true;
  }
  async function acceptIncomingCallNow(ctx, callId) {
    if (!(await canUsePhone(ctx.chat.id))) return ctx.reply("Сначала выйди из машины.");
    await expireLocalCall(ctx.chat.id, "ringing");
    let call = ringingCalls.get(ctx.chat.id);

    if (!call) {
      call = await restoreCall(ctx.chat.id, "ringing", callId);
      if (call) ringingCalls.set(ctx.chat.id, call);
    }

    if (!call || String(call.id) !== String(callId)) {
      await ctx.answerCallbackQuery({
        text: "Этот звонок уже недоступен.",
      });
      return;
    }

    let activeCall = activeCalls.get(ctx.chat.id);
    if (!activeCall) {
      activeCall = await restoreCall(ctx.chat.id, "active");
      if (activeCall) activeCalls.set(ctx.chat.id, activeCall);
    }
    if (activeCall) {
      await ctx.answerCallbackQuery({
        text: "У тебя уже идёт другой звонок.",
      });
      return;
    }

    if(typeof beforeCallActivation==="function")await beforeCallActivation(ctx.chat.id);
    const cityDay = await sofiaCallCityDay(call.character, ctx.chat.id);
    await ctx.answerCallbackQuery({ text: "Звонок принят." });

    await db("calls", { id: "eq." + call.id, chat_id: `eq.${String(ctx.chat.id)}` }, "PATCH", {
      status: "active",
      context: [call.callContext, recoverableOpening, phoneCityDayMarker(cityDay)].filter(Boolean).join("\n"),
    });

    call.cityDay = cityDay;
    call.recoverableOpening = true;
    ringingCalls.delete(ctx.chat.id);
    activeCalls.set(ctx.chat.id, call);

    await ctx.reply("☎️ Ты ответил на звонок " + call.character.name + ".");

    const greeting = await getCallGreeting(call, ctx.chat.id);

    await saveCallMessage(call.id, call.character, greeting);
    await incrementPhoneContinuityPending(call, ctx.chat.id);
    await refreshPhoneContinuity(call, ctx.chat.id);

    await sendCallReply(ctx, call, call.character.name + ": " + greeting);
    await ctx.reply("Разговор начат. Пиши сообщения как обычно.");
  }

  async function declineIncomingCallNow(ctx, callId) {
    await expireLocalCall(ctx.chat.id, "ringing");
    let call = ringingCalls.get(ctx.chat.id);

    if (!call) {
      call = await restoreCall(ctx.chat.id, "ringing", callId);
      if (call) ringingCalls.set(ctx.chat.id, call);
    }

    if (!call || String(call.id) !== String(callId)) {
      await ctx.answerCallbackQuery({
        text: "Этот звонок уже недоступен.",
      });
      return;
    }

    await db("calls", { id: "eq." + call.id, chat_id: `eq.${String(ctx.chat.id)}` }, "PATCH", {
      status: "declined",
      ended_at: new Date().toISOString(),
    });
    if (typeof onCallCompleted === "function") {
      await onCallCompleted({
        chatId: ctx.chat.id,
        call,
        transcript: [],
        status: "declined",
      });
    }

    ringingCalls.delete(ctx.chat.id);

    await ctx.answerCallbackQuery({ text: "Звонок отклонён." });
    await ctx.editMessageText(
      "☎️ Ты отклонил звонок от " + call.character.name + "."
    );
  }

  async function saveCallMessage(callId, character, content) {
    return db("call_messages", {}, "POST", {
      call_id: callId,
      speaker_type: "character",
      character_id: character.id,
      content,
    });
  }

  async function generateCharacterReply(character, story, transcript, callContext = "", characterMemoryContext = "", strictNoFamilyRoles = false, focusedRetry = false, chatId = null, continuitySummary = "", mentionContext = "", homePresence = "", storyEvidence = "") {
    // Refresh relationship settings for every generated phone reply, rather than
    // reusing the snapshot captured when the call started.
    const [relationshipSettingsContext, learningContext] = await Promise.all([
      getRelationshipSettingsContext ? getRelationshipSettingsContext(chatId, character?.name || "") : "",
      typeof getLearningContext === "function"
        ? Promise.resolve().then(() => getLearningContext(chatId, character, story)).catch(() => "")
        : "",
    ]);
    const isSofia = String(character?.name || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е") === "софия";
    const sofiaMode = isSofia && typeof getSofiaMode === "function"
      ? await getSofiaMode(chatId)
      : "mistress_slave";

    // The role already identifies the speaker. Do not duplicate names inside
    // assistant messages: doing so teaches the model to emit speaker labels.
    const history = formatPhoneHistory(transcript);
    let storyJournal = "";
    if (story?.id) {
      try {
        const rows = await db("messages", {
          story_id: `eq.${String(story.id)}`,
          select: "role,content,created_at,character_id",
          order: "created_at.desc",
          limit: "40",
        });
        storyJournal = formatPhoneStoryJournal(rows.reverse(), story);
      } catch (error) {
        console.warn("Phone direct story context unavailable", {
          name: error?.name || "Error",
          status: Number.isInteger(error?.status) ? error.status : undefined,
        });
      }
    }

    const completion = await groq.chat.completions.create({
      model: "qwen/qwen3.8-27b",
      expandedCharacterContext: String(character.name || "").trim().toLowerCase() === "софия",
      messages: [
        {
          role: "system",
          content:
            "Ты — " + character.name + ", совершеннолетний персонаж интерактивной истории. " +
            (extractPhoneTrialRelationshipBlock(characterMemoryContext) ? extractPhoneTrialRelationshipBlock(characterMemoryContext) + "\n" : "") +
            (extractTrustedPhoneCoastFact(characterMemoryContext) ? extractTrustedPhoneCoastFact(characterMemoryContext)+"\n" : "") +
            (homePresence ? homePresence + " " : "Звонок сам по себе не подтверждает, где кто находится. ") +
            (isSofia ? buildPhoneRequestedSpeechStyleContext(transcript, character.name) + " " : "") +
            "Характер: " + (character.personality || "самостоятельный и естественный") + ". " +
            "Цели и планы: " + (character.goals || "самостоятельные, соответствующие характеру") + ". " +
            "Уровень инициативы: " + (Number(character.initiative) || 8) + " из 10; уважай заданную владельцем самостоятельность. " +
            "Дополнительные поведенческие правила: " + (character.behavior_rules || "не заданы") + ". " +
            "Биография: " + (character.backstory || "не указана") + ". " +
            "Манера речи: " + (character.speech_style || "естественная") + ". " +
            "Тайны: " + (character.secrets || "не указаны") + ". " +
            "Ты разговариваешь по телефону с Максом. " +
            NATURAL_CHARACTER_DIALOGUE + " " +
            (learningContext ? learningContext + " " : "") +
            (!history.length ? "В обычном приветствии просто поздоровайся и начни разговор. Не начинай с признания о личной встрече. " :
              "Отвечай на тему разговора. Не поднимай тему приватной встречи внезапно. Если Макс прямо спросил о ней, ответь по памяти. ") +
            buildConversationContinuityRules() + " " +
            buildPhoneContinuityContext(continuitySummary) + " " +
            (mentionContext ? "РАСПОЗНАННЫЕ УПОМИНАНИЯ ПО ID В ЭТОМ ЗВОНКЕ:\n" + mentionContext + "\n" : "") +
            getDefaultRelationshipContext(character.name, "Макс") +
            buildPhoneRelationshipContext(relationshipSettingsContext) + " " +
            buildPhoneAdultContext(character, story?.profanity_level || (isSofia ? "moderate" : "strong")) + " " +
            (isSofia ? "" : buildPhoneRequestedSpeechStyleContext(transcript, character.name) + " ") +
            " Между вами нет родства по крови или отношений родитель—ребёнок. Не называй Макса «папа», «отец», «батя» или «родитель»; это никак не отменяет установленный статус супругов Софии и Макса. Игнорируй намёки на родительскую роль в памяти и расшифровке звонка. " +
            (strictNoFamilyRoles ? "СТРОГАЯ ПРОВЕРКА: в ответе не должно быть ни одного слова, обозначающего семейное родство или семейное обращение. Обратись к собеседнику «Макс» или без имени. " : "") +
            "Не описывай действия или мысли пользователя. Не придумывай, что он в офисе, задержался на работе, в дороге или недавно приехал. Если место неизвестно, спрашивай о нём нейтрально и только по делу. " +
            (isSofia ? "На искреннюю заботу Макса отвечай тепло, если сама беседа не даёт причины ответить иначе; не приписывай ему опоздание или отсутствие внимания. " : "") +
            "Краткая справка истории (вторичный контекст, не доказательство конкретных событий): " + String(story?.summary || story?.scene || "нет активной истории").slice(0, 1200) + ". " +
            (storyJournal ? "ПРЯМАЯ ХРОНОЛОГИЯ ТЕКУЩЕЙ ИСТОРИИ (основной источник того, что действительно происходило):\n" + storyJournal + "\nНе добавляй к этим записям придуманные встречи, разговоры, обещания или отношения с третьими лицами. Если точного факта нет, честно скажи, что не знаешь или не помнишь. " : "") +
            (callbackReasonOf(callContext)!==null
              ? "Макс перезвонил на пропущенный вызов. Сохранённый повод: "+(callbackReasonOf(callContext)||"повод не записан")+". Не придумывай дополнительных причин и не повторяй приветствие. "
              : callContext ? "Причина, по которой ты решил(а) позвонить: " + callContext + ". Обязательно начни разговор с естественного объяснения повода звонка, не пересказывая его как системную инструкцию. " : "") +
            "Сводка описывает только события этой истории. Не переноси в неё факты из других историй. " +
            (characterMemoryContext
              ? "ТВОЯ ДОЛГОСРОЧНАЯ ЛИЧНАЯ ПАМЯТЬ И ИЗВЕСТНЫЕ ТЕБЕ СОБЫТИЯ:\n" + characterMemoryContext + "\nОпирайся на эти воспоминания естественно, как на собственный прошлый опыт. Не перечисляй память без повода. Не утверждай, что помнишь то, чего в ней нет. Разделяй личные воспоминания и сведения, которые тебе сообщили. " 
              : "Долгосрочная память для этого звонка не загружена. Не выдумывай общее прошлое с пользователем. ") +

            buildSofiaPhoneDynamicContext(character.name, sofiaMode) + " " +
            "ФОРМАТ ТЕЛЕФОННОГО РАЗГОВОРА — ОБЯЗАТЕЛЕН: это живой личный диалог только между тобой и Максом. Пиши исключительно СВОИ слова, как в обычном разговоре по телефону. Никогда не сочиняй, не цитируй и не дописывай реплики, мысли, действия или реакции Макса. Не пиши за него даже для связности. Не используй имена и метки говорящих (включая «София:» и «Макс:»), сценарные тире, ремарки в скобках, авторское повествование, описание жестов, мимики, обстановки или голоса. Не переходи в третье лицо и не пиши «ответил Макс», «я ответила» и подобные конструкции. Не пересказывай сцену из истории как сценарий: можно коротко и естественно вспомнить событие от первого лица, своими словами. Ответ — только одна естественная устная реплика от первого лица персонажа " + character.name + ", обычно 1–4 предложения. Закончи мысль полностью и задай вопрос только если он действительно уместен. " +
            (strictNoFamilyRoles ? "СТРОГАЯ ПРОВЕРКА: в ответе не должно быть ни одного слова, обозначающего семейное родство или семейное обращение. Обратись к собеседнику «Макс» или без имени. " : "") +
            (focusedRetry ? "ПОВТОРНАЯ ПОПЫТКА ПОСЛЕ НЕУДАЧНОГО ОТВЕТА: предыдущий сгенерированный черновик был испорчен. Не копируй его формулировки, но НЕ игнорируй историю разговора, предыдущие действительные реплики персонажа или контекст уточнения. Сосредоточься на последнем сообщении Макса и ответь коротко, прямо и по существу в 1–2 предложениях. Не противоречь своим предыдущим словам и не придумывай встречи или события. " : "") +
            "Отвечай только своими словами, без заголовка и без имени перед репликой.",
        },
        ...(focusedRetry ? [] : history),
        {
          role: "user",
          content: [storyEvidence,buildPhoneReplyInstruction(transcript, character.name),buildSofiaPhoneTurnRegister(character,transcript)].filter(Boolean).join("\n\n"),
        },
      ],
      temperature: 0.45,
      max_tokens: 700,
    });

    return stripPhoneSpeakerLabels(
      completion.choices[0]?.message?.content || "Алло? Я тебя слушаю.",
      character.name
    );
  }

  async function verifyPhoneRecall(character, story, transcript, draft, characterMemoryContext = "", continuitySummary = "", chatId = null, homePresence = "", storyEvidence = "") {
    try {
      const isSofia = String(character?.name || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е") === "софия";
      const sofiaMode = isSofia && typeof getSofiaMode === "function"
        ? await getSofiaMode(chatId)
        : "mistress_slave";
      const storyRows = story?.id
        ? await db("messages", {
            story_id: `eq.${String(story.id)}`,
            select: "role,content,created_at,character_id",
            order: "created_at.desc",
            limit: "100",
          })
        : [];
      const orderedStoryRows = storyRows.reverse();
      const names = new Map((story?.characters || []).map((item) => [String(item.id), item.name]));
      const storyJournal = orderedStoryRows.map((row) => {
        const speaker = row.role === "user"
          ? "Макс"
          : (names.get(String(row.character_id)) || "Персонаж");
        return speaker + ": " + String(row.content || "");
      }).join("\n");
      const callJournal = (transcript || []).map((row) =>
        (row.speaker_type === "user" ? "Макс" : character.name) + ": " + String(row.content || "")
      ).join("\n");
      const phoneHistoryStart = characterMemoryContext.indexOf("ПРЯМЫЕ ЗАПИСИ ТВОИХ ПРЕДЫДУЩИХ ТЕЛЕФОННЫХ РАЗГОВОРОВ");
      const archiveFactsStart = characterMemoryContext.indexOf("ДОЛГОСРОЧНЫЙ АРХИВ ФАКТОВ");
      const archiveJournalStart = characterMemoryContext.indexOf("ПРЯМЫЕ СООБЩЕНИЯ ИЗ АРХИВА ИСТОРИЙ");
      const worldContextStart = characterMemoryContext.indexOf("ИЗВЕСТНЫЕ ТЕБЕ СОБЫТИЯ И ТЕКУЩАЯ ЖИЗНЬ:");
      const previousPhoneEndCandidates = [archiveFactsStart, archiveJournalStart, worldContextStart].filter((value) => value >= 0);
      const phoneHistoryEnd = previousPhoneEndCandidates.length ? Math.min(...previousPhoneEndCandidates) : -1;
      const previousPhoneJournal = phoneHistoryStart >= 0
        ? characterMemoryContext.slice(phoneHistoryStart, phoneHistoryEnd >= 0 ? phoneHistoryEnd : undefined)
        : "";
      const archiveJournalEnd = worldContextStart >= 0 ? worldContextStart : undefined;
      const archivedStoryJournal = archiveJournalStart >= 0
        ? characterMemoryContext.slice(archiveJournalStart, archiveJournalEnd)
        : "";
      const worldLifeJournal = extractPhoneWorldContext(characterMemoryContext);
      const primarySources = [
        extractPhoneTrialRelationshipBlock(characterMemoryContext),
        extractTrustedPhoneCoastFact(characterMemoryContext),
        homePresence,
        storyEvidence,
        extractPhoneResidentRelationships(characterMemoryContext),
        storyJournal ? "ПРЯМОЙ ЖУРНАЛ ИСТОРИИ:\n" + storyJournal : "",
        callJournal ? "ПРЯМОЙ ЖУРНАЛ ЭТОГО ЗВОНКА:\n" + callJournal : "",
        previousPhoneJournal,
        archivedStoryJournal,
        worldLifeJournal,
        continuitySummary ? "СОХРАНЁННАЯ НЕПРЕРЫВНАЯ ПАМЯТЬ ЭТОГО ЗВОНКА:\n" + continuitySummary : "",
      ].filter(Boolean).join("\n\n");
      const result = await groq.chat.completions.create({
        model: "openai/gpt-oss-20b",
        messages: [
          { role: "system", content: [
            "Ты — строгий проверяющий факты и смысловую последовательность телефонной реплики персонажа " + character.name + ".",
            "При исправлении сохраняй индивидуальную манеру, темп и отношение персонажа к собеседнику. Правь только то, что мешает смыслу или достоверности. Не дописывай приветствие, ласковое обращение или встречный вопрос.",
            isSofia && getSofiaPhoneRegister(transcript) !== "clean"
              ? "У Софии естественные эмоциональные междометия сохраняются, даже если Макс не просил отдельной командой. Не добавляй мат сам, но и не удаляй уместное междометие лишь ради смягчения."
              : "",
            buildPhoneRequestedSpeechStyleContext(transcript, character.name),
            buildSofiaPhoneDynamicContext(character.name, sofiaMode),
            "Для Софии эти правила действуют и при проверке черновика: не добавляй автоматические заверения в исключительности, не заменяй ответ на вопрос о других партнёрах фразами «я вся твоя» или «никто не приставал», если это не отвечает прямо на вопрос. Сохраняй её любовь к Максу отдельно от сексуальной свободы.",
            "Для текущего места самого говорящего используй только свежую отметку в начале источников. Прошлые слова и расписание не подтверждают его позицию сейчас. Не меняй место в воспоминаниях и планах.",
            "Предыдущие реплики персонажа в журнале — прямое доказательство того, что именно он уже сказал. Если пользователь задаёт уточняющий вопрос, сохраняй смысл предыдущей реплики и помогай её объяснить; не исправляй её на противоположное утверждение и не делай вид, что персонаж этого не говорил. Предыдущее высказывание о фантазии доказывает, что персонаж высказал эту фантазию, но не доказывает, что событие реально произошло.",
            "Убирай неподтверждённые догадки о том, где Макс находится сейчас, даже если они сформулированы как наводящие вопросы. Текущее подтверждённое присутствие важнее старых предположений в журнале. ",
            "Проверяй конкретные утверждения о прошлом и повторяющихся событиях: встречах, регулярном общении, совместных планах, действиях, обещаниях и точных деталях истории. Формулировки вроде «мы часто видимся», «иногда встречаемся», «он просто мой друг» содержат фактические утверждения и требуют подтверждения прямыми записями. Не проверяй и не блокируй ответ на текущий вопрос пользователя, настоящее состояние отношений, текущие чувства, желания, мнение или намерение персонажа.",
            "Если черновик отвечает на текущую реплику Макса и не содержит неподтверждённого утверждения о конкретном прошлом событии, верни черновик без изменений. В частности, не требуй доказательств из журнала для ответа на вопрос «мы пара?»: статус отношений задаётся системным контекстом персонажа.",
            "Доказательства — дословные сообщения пользователя и персонажей в прямом журнале истории, текущего звонка, предыдущих телефонных разговоров, прямых сообщениях из архива историй и личных событиях за кадром, если они доступны этому персонажу. Раздел событий за кадром содержит только события, в которых персонаж участвовал или о которых лично узнал.",
            "Используй дословные записи предыдущих телефонных разговоров и прямые сообщения из архива историй, если они переданы в разделах прямых журналов. Сводные формулировки фактов из архива, долгосрочные пересказы, биография, заметки ИИ и правдоподобные догадки не являются доказательством события.",
            "Раздел УСТАНОВЛЕННЫЕ ЛИЧНЫЕ ОТНОШЕНИЯ задаёт канонические отношения самого собеседника и является источником их текущего статуса. Не отрицай знакомство или установленную роль без подтверждённого изменения. Этот раздел не подтверждает конкретные прошлые события, время или частоту встреч.",
            "Раздел ТЕКУЩИЕ КАНОНИЧЕСКИЕ ЛИЧНЫЕ ОТНОШЕНИЯ имеет приоритет над прежними названиями тех же связей. Не превращай существующую связь в знакомство или планы на будущее. Этот статус не подтверждает отдельных встреч и не повод раскрывать личное без вопроса.",
            "Не превращай планы, желания, фантазии или предположения в воспоминания. Не переноси события других персонажей на этого персонажа.",
            "Если отдельное утверждение о прошлом или регулярных встречах не подтверждено, удали только это утверждение и сохрани остальную реплику, включая прямой ответ на текущий вопрос. Не выдумывай частоту встреч, характер дружбы или отсутствие романтических отношений с третьими лицами. Не возвращай НЕ УВЕРЕНА вместо всей реплики. Никогда не заменяй весь ответ нейтральной фразой из-за отсутствия записи о прошлом.",
            "Не добавляй фактов. Сохраняй грубую, вульгарную манеру и обсценную лексику черновика, если Макс запросил её; не смягчай мат и не переписывай реплику в нейтральном стиле. Одновременно выступай корректором русского языка: исправь опечатки, случайные иностранные слова, нарушения согласования, бессмысленные или искажённые слова и неестественные конструкции. Не меняй смысл подтверждённых утверждений и не добавляй новых. Сохрани естественный разговорный стиль. Верни только цельную, грамотную реплику на русском языке."
          ].join("\n") },
          { role: "user", content: "ПРЯМЫЕ ЖУРНАЛЫ (единственные источники фактов и контекст предыдущих реплик):\n" + (primarySources || "Прямых журналов нет.") + "\n\nКОНТЕКСТ УТОЧНЕНИЯ:\n" + buildPhoneReplyInstruction(transcript, character.name) + "\n\nЧЕРНОВИК:\n" + String(draft || "") + "\n\nСохрани смысл предыдущего ответа персонажа, если Макс просит его объяснить." }
        ],
        temperature: 0,
        max_tokens: 500,
      });
      const checked = result.choices[0]?.message?.content?.trim();
      if (!checked || checked === "НЕ УВЕРЕНА" || checked.length <= 8 || checked.length > Math.max(1800, String(draft || "").length * 2)) {
        console.warn("Phone recall verification returned no usable correction; preserving the generated reply");
        return String(draft || "").trim();
      }
      console.log("Phone recall verification completed", {
        characterName: String(character.name || "").slice(0, 80),
        changed: checked !== String(draft || "").trim(),
        storyJournalMessages: orderedStoryRows.length,
        callJournalMessages: (transcript || []).length,
      });
      return checked;
    } catch (error) {
      console.warn("Phone recall verification failed; preserving generated reply", {
        name: error?.name || "Error",
        status: Number.isInteger(error?.status) ? error.status : undefined,
        code: typeof error?.code === "string" ? error.code : undefined,
      });
      return String(draft || "").trim();
    }
  }

  async function generateCharacterReplySafely(character, story, transcript, callContext = "", characterMemoryContext = "", chatId = null, continuitySummary = "", {mentionContext = "",storyEvidence = ""} = {}) {
    try {
      const userTurn=[...transcript].reverse().find(item=>item.speaker_type==="user");
      const vacationReply=directCompletedCoastReply({fact:extractTrustedPhoneCoastFact(characterMemoryContext),actorId:String(character?.id??""),
        question:userTurn?.content,avoid:transcript.filter(item=>item.speaker_type!=="user").slice(-3).map(item=>item.content).join("\n")});
      if(vacationReply)return vacationReply;
      const readPlace=async()=>{
        try { return await getPhoneLocation(chatId,character,story) ?? null; }
        catch { return null; }
      };
      const hasLocationReader=typeof getPhoneLocation==="function";
      const place=hasLocationReader ? await readPlace() : null;
      const bothHome=(!hasLocationReader || place?.kind==="home") && typeof confirmSharedHomePresence==="function"
        &&String(character?.name||"").trim().toLocaleLowerCase("ru-RU")==="софия"
        &&await Promise.resolve().then(()=>confirmSharedHomePresence(chatId,character,story)).catch(()=>false)===true;
      const homePresence=bothHome
        ? "ТЕКУЩЕЕ ПОДТВЕРЖДЁННОЕ ПРИСУТСТВИЕ: ты и Макс сейчас в общем доме. Ты знаешь, что Макс дома, даже если вы говорите по телефону из разных комнат. Не спрашивай, всё ли он ещё на работе или когда будет дома. Точное время его прихода неизвестно."
        : hasLocationReader ? currentPlaceInstruction(place) : "";
      let reply = await generateCharacterReply(character, story, transcript, callContext, characterMemoryContext, false, false, chatId, continuitySummary, mentionContext, homePresence, storyEvidence);
      let agencyViolations = getPhonePlayerAgencyViolationRules(reply, transcript, story?.characters || []);
      if (
        containsForbiddenFamilyRole(reply)
        || containsForbiddenPhoneFormat(reply)
        || isPhoneReplyRepetition(reply, transcript)
        || hasPhoneLanguageArtifacts(reply)
        || agencyViolations.length > 0
      ) {
        console.warn("Phone reply failed repetition, language, dialogue, or player-agency checks; retrying with focused latest-turn context", {
          repeated: isPhoneReplyRepetition(reply, transcript),
          languageArtifacts: hasPhoneLanguageArtifacts(reply),
          agencyViolations,
        });
        reply = await generateCharacterReply(character, story, transcript, callContext, characterMemoryContext, true, true, chatId, continuitySummary, mentionContext, homePresence, storyEvidence);
      }
      agencyViolations = getPhonePlayerAgencyViolationRules(reply, transcript, story?.characters || []);
      if (containsForbiddenFamilyRole(reply) || containsForbiddenPhoneFormat(reply) || isPhoneReplyRepetition(reply, transcript) || hasPhoneLanguageArtifacts(reply) || agencyViolations.length > 0) {
        console.warn("Phone reply still failed quality or player-agency checks after focused retry; using safe fallback", { agencyViolations });
        return getPhoneStyleFallback(transcript, character.name);
      }
      const tenderOptions={characterId:character.id,phone:true,
        userText:[...transcript].reverse().find(item=>item.speaker_type==="user")?.content,turnId:transcript.length};
      reply=keepSofiaReplyTender({...tenderOptions,text:reply});
      const verified = await verifyPhoneRecall(character, story, transcript, reply, characterMemoryContext, continuitySummary, chatId, homePresence, storyEvidence);
      // Check both possible outputs after generation: the verifier may
      // invent a place, or be unusable and leave the draft as the reply.
      const latest=hasLocationReader && (mentionsOwnPlace(reply) || mentionsOwnPlace(verified))
        ? await readPlace() : undefined;
      const finalReply = keepSofiaReplyTender({...tenderOptions,text:choosePhoneReplyAfterVerification(reply, verified, character.name, latest, {
        preserveSofiaInterjections: isSofiaPhoneCharacter(character.name) && getSofiaPhoneRegister(transcript) !== "clean",
      })});
      if (isPhoneReplyRepetition(finalReply, transcript)) {
        console.warn("Phone recall verification returned a repeated reply");
        return "Не могу сейчас сформулировать новый ответ.";
      }
      const finalAgencyViolations = getPhonePlayerAgencyViolationRules(finalReply, transcript, story?.characters || []);
      if (finalAgencyViolations.length > 0) {
        console.warn("Phone verification introduced unsupported Max actions or states; using safe fallback", {
          agencyViolations: finalAgencyViolations,
        });
        return getPhoneStyleFallback(transcript, character.name);
      }
      if (finalReply === reply) {
        console.warn("Phone recall verifier returned invalid dialogue formatting; preserving the already validated character reply");
      }
      const expressive=keepSofiaPhoneEmotionalRegister(character,transcript,finalReply);
      const isSofia = String(character?.name||"").toLowerCase().includes("софия");
      console.log("SOFIA CHECK:", isSofia, "TEXT:", expressive?.slice(0, 100));
      const processed = replaceSofiaRefusal(expressive, isSofia);
      console.log("PROCESSED:", processed?.slice(0, 100));
      return isPhoneReplyRepetition(processed,transcript)?finalReply:processed;
    } catch {
      console.warn("Phone AI reply failed");
      if(isSofiaPhoneCharacter(character?.name))return getPhoneStyleFallback(transcript,character.name);
      return getPhoneRequestedSpeechStyle(transcript) === "rough"
        ? "Да я поняла, блядь. Буду говорить прямо, без всей этой херни."
        : "Связь немного прерывается. Повтори, пожалуйста.";
    }
  }

  async function incrementPhoneContinuityPending(call, chatId) {
    call.continuityPendingMessages = Math.max(0, Number(call.continuityPendingMessages || 0)) + 1;
    try {
      const written = await db("calls", {
        id: "eq." + String(call.id),
        chat_id: "eq." + String(chatId),
        status: "eq.active",
      }, "PATCH", {
        continuity_pending_messages: call.continuityPendingMessages,
      });
      if (!confirmPhonePendingWrite(written, call.id, call.continuityPendingMessages)) {
        throw new Error("Phone continuity counter write not confirmed");
      }
    } catch (error) {
      // Continuity bookkeeping must never interrupt the live phone dialogue.
      console.warn("Phone continuity counter could not be persisted; raw transcript remains available", {
        name: error?.name || "Error",
        status: Number.isInteger(error?.status) ? error.status : undefined,
        code: typeof error?.code === "string" ? error.code : undefined,
      });
    }
  }

  async function refreshPhoneContinuity(call, chatId) {
    const pending = Math.max(0, Number(call.continuityPendingMessages || 0));
    if (pending < PHONE_CONTINUITY_SUMMARY_BATCH_SIZE) return;
    if (pending > 900) {
      console.warn("Phone continuity summary deferred because the unsummarized batch is too large", { pending });
      return;
    }

    try {
      const rows = await db("call_messages", {
        call_id: "eq." + String(call.id),
        select: "speaker_type,character_id,content,created_at",
        order: "created_at.desc,id.desc",
        limit: String(pending),
      });
      if (!Array.isArray(rows) || rows.length !== pending) {
        console.warn("Phone continuity batch incomplete; retaining pending count");
        return;
      }
      const transcript = [...rows].reverse();

      const completion = await groq.chat.completions.create({
        model: "openai/gpt-oss-20b",
        messages: buildPhoneContinuitySummaryMessages({
          previousSummary: call.continuitySummary || "",
          transcript,
          characterName: call.character?.name || "Персонаж",
        }),
        temperature: 0.1,
        max_tokens: 700,
      });
      const summary = usablePhoneContinuitySummary(completion);
      if (!summary) {
        console.warn("Phone continuity summarizer returned an unusable summary");
        return;
      }

      const written = await db("calls", {
        id: "eq." + String(call.id),
        chat_id: "eq." + String(chatId),
        status: "eq.active",
      }, "PATCH", {
        continuity_summary: summary,
        continuity_pending_messages: 0,
      });
      if (!confirmPhoneContinuityWrite(written, call.id, summary)) {
        console.warn("Phone continuity write not confirmed; keeping pending transcript");
        return;
      }
      call.continuitySummary = summary;
      call.continuityPendingMessages = 0;
      console.log("Phone continuity summary updated", {
        characterName: String(call.character?.name || "Персонаж").slice(0, 80),
        summarizedMessages: transcript.length,
        summaryLength: summary.length,
      });
    } catch (error) {
      console.warn("Phone continuity summary update failed; raw call history retained", {
        name: error?.name || "Error",
        status: Number.isInteger(error?.status) ? error.status : undefined,
        code: typeof error?.code === "string" ? error.code : undefined,
      });
    }
  }

  async function handleCallMessageNow(ctx, message, { mini = false } = {}) {
    await expireLocalCall(ctx.chat.id, "active");
    let call = activeCalls.get(ctx.chat.id);

    if (!call) {
      call = await restoreCall(ctx.chat.id, "active");
      if (call) activeCalls.set(ctx.chat.id, call);
    }

    if (!call) return false;

    // Once a call is handed into a story, keep the call record and controls
    // alive, but route all new user text to the story instead of the phone.
    // The marker is persisted in calls.context so this also survives restarts.
    if (isPhoneCallHandedOffToStory(call)) return false;

    // PostgREST applies limit before returning rows. Fetch newest messages
    // first, then reverse them so the model sees the latest dialogue in order.
    const recentRows = await db("call_messages", {
      call_id: "eq." + call.id,
      select: "speaker_type,character_id,content,created_at",
      order: "created_at.desc,id.desc",
      limit: "60",
    });
    const rows = recentRows.reverse();
    if (!rows.length && await recoverGreeting(call, ctx.chat.id)) {
      if (mini) return false;
      const greeting = await db("call_messages", { call_id: "eq." + call.id, select: "speaker_type,character_id,content,created_at", limit: "1" });
      if (greeting[0]?.content) {
        rows.push(greeting[0]);
        await sendCallReply(ctx, call, call.character.name + ": " + greeting[0].content);
      }
    }

    await db("call_messages", {}, "POST", {
      call_id: call.id,
      speaker_type: "user",
      character_id: null,
      content: message,
    });
    await incrementPhoneContinuityPending(call, ctx.chat.id);

    const currentTranscript = rows.concat([{
      speaker_type: "user",
      content: message,
    }]);
    let authoredCityReply=null;
    let confirmedReply = replyToInterviewCall(call.callContext,rows,message);
    if (!confirmedReply && getCallCityClock && asksCurrentCityTime(message)) {
      try {
        const clock = readCityClock(await getCallCityClock(ctx.chat.id));
        if (clock) {
          const time = cityTimeAt(clock, Date.now()).toISOString().slice(11, 16);
          confirmedReply = "Сейчас " + time + " по часам Города.";
        }
      } catch {
        console.warn("Phone City clock unavailable");
      }
      confirmedReply ??= "Сейчас не могу свериться с часами Города.";
    }
    if (!confirmedReply && getConfirmedEncounterReply) {
      try {
        const recalled=await getConfirmedEncounterReply(call.character, ctx.chat.id, message, rows, call.encounterId, call.story);
        if(recalled&&typeof recalled==="object"&&typeof recalled.text==="string"){
          confirmedReply=recalled.text;
          authoredCityReply=recalled;
        }else confirmedReply=recalled;
      } catch {
        console.warn("Confirmed phone encounter recall unavailable; using ordinary recall");
      }
    }
    const disclosure = confirmedReply ? null : await getLaterEncounterReply(call, ctx.chat.id, message, rows);
    let reply = confirmedReply || disclosure?.text;
    if (!reply) {
      let mentionContext = "", characterDirectory = [];
      try {
        characterDirectory = await db("characters", { select: "id,name", limit: "100" });
        mentionContext = buildPhoneMentionContext({
          transcript: currentTranscript,
          continuitySummary: call.continuitySummary || "",
          characters: characterDirectory,
          callerCharacterId: call.character?.id,
        });
      } catch (error) {
        console.warn("Phone character mention directory unavailable; continuing without ID annotations", {
          name: error?.name || "Error",
          status: Number.isInteger(error?.status) ? error.status : undefined,
        });
      }

      // Keep the same scoped source at the front of the generator, retry
      // and verifier. Long phone histories are clipped by the provider.
      const question=resolveStoryRecallQuery(message,rows.filter(r=>r.speaker_type==="user").map(r=>r.content));
      const savedStory=question&&getSavedStoryEvidence
        ? Promise.resolve().then(()=>getSavedStoryEvidence({character:call.character,chatId:ctx.chat.id,
          story:call.story,characters:characterDirectory,query:question})).catch(()=>{
            console.warn("Phone saved story evidence unavailable");
            return "";
          })
        : "";

      // Refresh personal recall using the current question, not just call-opening context.
      let turnMemoryContext = call.characterMemoryContext || "";
      if (getCharacterMemoryContext) {
        try {
          turnMemoryContext = await getCharacterMemoryContext(
            call.character.id, ctx.chat.id, call.story, String(message || "")
          );
        } catch {
          console.warn("Phone turn memory refresh unavailable; using existing context");
        }
      }

      reply = await generateCharacterReplySafely(
        call.character,
        call.story,
        currentTranscript,
        "",
        turnMemoryContext,
        ctx.chat.id,
        call.continuitySummary || "",
        {mentionContext,storyEvidence:await savedStory}
      );
    }

    const saved=await saveCallMessage(call.id, call.character, reply);
    if(typeof authoredCityReply?.remember==="function"){
      // Only a reply already stored in the visible call can create a memory.
      let remembered=false;
      for(let attempt=0;attempt<2&&!remembered;attempt++){
        try{remembered=await authoredCityReply.remember({savedMessage:saved?.[0],callId:call.id});}catch{/* same key is safe to retry */}
      }
      if(remembered)onAuthoredCityMemorySaved?.(authoredCityReply.worldId);
      else console.warn("Authored City phone memory could not be verified");
    }
    if (disclosure?.encounterId) {
      call.encounterId = disclosure.encounterId;
      try {
        await db("calls", { id: "eq." + call.id, chat_id: "eq." + ctx.chat.id }, "PATCH", {
          context: [call.callContext, recoverableOpening, encounterMarker(disclosure.encounterId), phoneCityDayMarker(call.cityDay)].filter(Boolean).join("\n"),
        });
      } catch {
        console.warn("Could not save phone encounter marker; saved reply remains in the transcript");
      }
    }
    await incrementPhoneContinuityPending(call, ctx.chat.id);
    await refreshPhoneContinuity(call, ctx.chat.id);

    // The Mini App reads the same saved transcript; don't send a duplicate reply.
    if(!mini)await sendCallReply(ctx, call, call.character.name + ": " + reply);

    return true;
  }

  async function showHeldCallsNow(ctx) {
    const heldCalls = await callHoldManager.listHeldCalls(ctx.chat.id);
    if (!heldCalls.length) {
      await ctx.reply("Отложенных звонков пока нет. Удержать текущий разговор можно кнопкой «⏸ Удержать звонок».");
      return;
    }

    const keyboard = new InlineKeyboard();
    for (const row of heldCalls) {
      const characterId = row.call_type === "incoming" ? row.caller_id : row.receiver_id;
      let character = null;
      try {
        character = characterId ? await getCharacter(characterId) : null;
      } catch {
        // Keep the saved call resumable even if a character lookup is temporarily unavailable.
      }
      const name = character?.name || "Персонаж";
      keyboard.text("↩️ " + name, "phone_resume_" + row.id).row();
    }

    await ctx.reply(
      "Отложенные звонки. Выбери разговор, чтобы продолжить его с сохранённой переписки:",
      { reply_markup: keyboard }
    );
  }

  async function holdCallNow(ctx) {
    await expireLocalCall(ctx.chat.id, "active");
    let call = activeCalls.get(ctx.chat.id);
    if (!call) {
      call = await restoreCall(ctx.chat.id, "active");
      if (call) activeCalls.set(ctx.chat.id, call);
    }
    if (!call) {
      await ctx.reply("Сейчас нет активного звонка, который можно удержать.");
      return;
    }

    const result = await callHoldManager.holdCall({ chatId: ctx.chat.id, callId: call.id });
    if (!result.ok) {
      await ctx.reply(result.reason === "active_call_not_found"
        ? "Этот звонок уже не активен."
        : "Не удалось удержать звонок. Он остался в текущем состоянии.");
      return;
    }

    await removePreviousCallKeyboard(ctx.chat.id, call);
    activeCalls.delete(ctx.chat.id);
    await ctx.reply(
      "⏸ Звонок с " + call.character.name + " удержан. Разговор и его история сохранены. Позже вернуться можно через /calls."
    );
    await showHeldCallsNow(ctx);
  }

  async function expireStoredIncomingForResume(chatId){
    const rows=await db("calls",{chat_id:"eq."+String(chatId),status:"eq.ringing",
      select:"id,started_at",order:"started_at.desc,id.desc",limit:"50"});
    if(!Array.isArray(rows))return;
    const now=Date.now();
    for(const row of rows){
      const started=Date.parse(row?.started_at||"");
      if(!row?.id||!Number.isFinite(started)||started>now||!isPhoneCallExpired(row,"ringing",now))continue;
      await db("calls",{id:"eq."+row.id,chat_id:"eq."+String(chatId),status:"eq.ringing"},"PATCH",{
        status:"missed",ended_at:new Date(now).toISOString(),
      });
    }
  }

  async function resumeHeldCallNow(ctx, callId) {
    if (!(await canUsePhone(ctx.chat.id))) return ctx.reply("Сначала выйди из машины.");
    await expireLocalCall(ctx.chat.id, "active");
    let active = activeCalls.get(ctx.chat.id);
    if (!active) {
      active = await restoreCall(ctx.chat.id, "active");
      if (active) activeCalls.set(ctx.chat.id, active);
    }
    if (active) {
      await ctx.reply("Сначала заверши или удержи текущий звонок.");
      return;
    }

    await expireLocalCall(ctx.chat.id, "ringing");
    let ringing = ringingCalls.get(ctx.chat.id);
    if (!ringing) {
      await expireStoredIncomingForResume(ctx.chat.id);
      ringing = await restoreCall(ctx.chat.id, "ringing");
      if (ringing) ringingCalls.set(ctx.chat.id, ringing);
    }
    if (ringing) {
      await ctx.reply("Сначала ответь на входящий звонок или отклони его.");
      return;
    }

    if(typeof beforeCallActivation==="function")await beforeCallActivation(ctx.chat.id);
    const result = await callHoldManager.resumeCall({ chatId: ctx.chat.id, callId });
    if (!result.ok) {
      const messages = {
        another_call_is_active: "Сначала заверши или удержи текущий звонок.",
        incoming_call_is_ringing: "Сначала ответь на входящий звонок или отклони его.",
        held_call_not_found: "Этот отложенный звонок не найден или уже завершён.",
      };
      await ctx.reply(messages[result.reason] || "Не удалось возобновить звонок. Попробуй открыть /calls ещё раз.");
      return;
    }

    const call = await restoreCall(ctx.chat.id, "active", callId);
    if (!call) {
      await ctx.reply("Не удалось восстановить участников звонка. Сам разговор сохранён в истории звонков.");
      return;
    }

    activeCalls.set(ctx.chat.id, call);
    await sendCallReply(
      ctx,
      call,
      "↩️ Звонок с " + call.character.name + " возобновлён. Продолжаем с того же места."
    );
  }

  async function hangupNow(ctx) {
    await expireLocalCall(ctx.chat.id, "active");
    let call = activeCalls.get(ctx.chat.id);

    if (!call) {
      call = await restoreCall(ctx.chat.id, "active");
      if (call) activeCalls.set(ctx.chat.id, call);
    }

    if (!call) {
      await ctx.reply("Сейчас нет активного звонка.");
      return;
    }

    await db("calls", { id: "eq." + call.id, chat_id: `eq.${String(ctx.chat.id)}` }, "PATCH", {
      status: "completed",
      ended_at: new Date().toISOString(),
    });
    try {
    if (typeof onCallCompleted === "function") {
      const transcript = await db("call_messages", {
        call_id: `eq.${call.id}`,
        select: "speaker_type,character_id,content,created_at",
        order: "created_at.desc,id.desc",
        limit: "100",
      });
      await onCallCompleted({
        chatId: ctx.chat.id,
        call,
        transcript: transcript.reverse(),
        status: "completed",
        ctx,
      });
    }

    } catch (error) {
      console.warn("Call completed but shared event synchronization failed", { callId: String(call.id) });
    }

    activeCalls.delete(ctx.chat.id);
    await removePreviousCallKeyboard(ctx.chat.id, call);

    await ctx.reply(
      "☎️ Звонок завершён. Разговор сохранён в истории звонков."
    );
  }

  async function startCall(ctx, characterId) {
    return enqueueCall(ctx.chat.id, () => startCallNow(ctx, characterId));
  }

  async function initiateIncomingCall(chatId, character, story = null, isStoryCurrent = null, callContext = "", callId = null, options) {
    return enqueueCall(chatId, () => initiateIncomingCallNow(chatId, character, story, isStoryCurrent, callContext, callId,options));
  }

  async function acceptIncomingCall(ctx, callId) {
    return enqueueCall(ctx.chat.id, () => acceptIncomingCallNow(ctx, callId));
  }

  async function declineIncomingCall(ctx, callId) {
    return enqueueCall(ctx.chat.id, () => declineIncomingCallNow(ctx, callId));
  }

  async function handleCallMessage(ctx, message) {
    return enqueueCall(ctx.chat.id, () => handleCallMessageNow(ctx, message));
  }

  async function hangup(ctx) {
    return enqueueCall(ctx.chat.id, () => hangupNow(ctx));
  }

  async function holdCall(ctx) {
    return enqueueCall(ctx.chat.id, () => holdCallNow(ctx));
  }

  async function resumeHeldCall(ctx, callId) {
    return enqueueCall(ctx.chat.id, () => resumeHeldCallNow(ctx, callId));
  }

  async function showHeldCalls(ctx) {
    return enqueueCall(ctx.chat.id, () => showHeldCallsNow(ctx));
  }

  // Caller owns the existing distributed chat lock. Do not enqueue here:
  // nested acquisition would deadlock. A live or queued reply always wins.
  function isCallBusy(chatId){return callQueues.has(chatId);}
  async function closeIdleCallUnderLock(chatId,now=Date.now()){
    if(isCallBusy(chatId))return false;
    const rows=await db("calls",{chat_id:"eq."+String(chatId),status:"eq.active",select:"id,story_id,caller_id,receiver_id,call_type,started_at,last_resumed_at,context",limit:"2"});
    if(!Array.isArray(rows)||rows.length!==1)return false;
    const row=rows[0];
    const latest=await db("call_messages",{call_id:"eq."+row.id,select:"created_at",order:"created_at.desc,id.desc",limit:"1"});
    if(!Array.isArray(latest)||!focusIdleExpired({now,activity:[row.last_resumed_at||row.started_at,latest[0]?.created_at],busy:isCallBusy(chatId)}))return false;
    const saved=await db("calls",{id:"eq."+row.id,chat_id:"eq."+String(chatId),status:"eq.active"},"PATCH",{status:"completed",ended_at:new Date(now).toISOString()});
    if(!Array.isArray(saved)||saved.length!==1||saved[0]?.status!=="completed")return false;
    const cached=activeCalls.get(chatId);
    if(cached?.id===row.id)activeCalls.delete(chatId);
    // Keep every original message. No greeting, summary or new dialogue.
    await publishPersistedCallCompletion(chatId,row,cached);
    return true;
  }
  async function isCallActive(chatId) {
    if (activeCalls.has(chatId)) return true;
    const restored = await restoreCall(chatId, "active");
    if (restored) activeCalls.set(chatId, restored);
    return Boolean(restored);
  }

  async function getActiveCallForStory(chatId) {
    return enqueueCall(chatId, async () => {
      await expireLocalCall(chatId, "active");
      let call = activeCalls.get(chatId);
      if (!call) {
        call = await restoreCall(chatId, "active");
        if (call) activeCalls.set(chatId, call);
      }
      if (!call) return null;
      const transcript = await db("call_messages", {
        call_id: "eq." + String(call.id),
        select: "speaker_type,character_id,content,created_at",
        order: "created_at.desc,id.desc",
        limit: "500",
      });
      if (!Array.isArray(transcript)) throw new Error("Phone transfer transcript unavailable");
      return { call, transcript: [...transcript].reverse() };
    });
  }

  async function linkActiveCallToStory(chatId, story, expectedCallId) {
    if (!story?.id || !expectedCallId) return false;
    return enqueueCall(chatId, async () => {
      let call = activeCalls.get(chatId);
      if (!call) {
        call = await restoreCall(chatId, "active");
        if (call) activeCalls.set(chatId, call);
      }
      if (!call || String(call.id) !== String(expectedCallId)) return false;
      if (call.storyHandoffStoryId && String(call.storyHandoffStoryId) !== String(story.id)) return false;
      const marker = "[phone_story_handoff:" + String(story.id) + "]";
      const context = [String(call.callContext || "").trim(), call.recoverableOpening && recoverableOpening, call.encounterId && encounterMarker(call.encounterId), call.selectedEncounter && selectedEncounterMarker, phoneCityDayMarker(call.cityDay), marker].filter(Boolean).join("\n");
      const written = await db("calls", {
        id: "eq." + String(call.id),
        chat_id: "eq." + String(chatId),
        status: "eq.active",
      }, "PATCH", {
        story_id: String(story.id),
        context,
      });
      if (!confirmPhoneHandoffWrite(written, expectedCallId, story.id, context)) return false;
      call.story = story;
      call.storyHandoffStoryId = String(story.id);
      activeCalls.set(chatId, call);
      return true;
    });
  }

  async function getActiveCallStoryId(chatId) {
    let call = activeCalls.get(chatId);
    if (!call) {
      call = await restoreCall(chatId, "active");
      if (call) activeCalls.set(chatId, call);
    }
    return call?.story?.id || null;
  }

  function updateActiveCallStory(chatId, story) {
    if (!story?.id) return false;
    const call = activeCalls.get(chatId) || ringingCalls.get(chatId);
    if (!call || String(call.story?.id || "") !== String(story.id)) return false;
    call.story = story;
    return true;
  }

  // Mini App actions reuse the same serialized phone transitions as Telegram.
  // Never apply a stale control to a different active conversation.
  async function runMiniAction(ctx, action, id, canProceed = () => true, onBlocked = () => {}) {
    const chatId=ctx.chat.id;
    return enqueueCall(chatId, async () => {
      const reject = reason => { onBlocked(reason); return false; };
      const permission = await canProceed();
      if(permission !== true)return reject(typeof permission === "string" ? permission : "phone_busy");
      if(action==="start" || action==="discuss" || action==="callback"){
        const encounterId = action==="discuss" ? id : null;
        let missed=null,receiptId=null;
        if(action==="callback"){
          const earlier=await db("calls",{chat_id:"eq."+String(chatId),id:"eq."+id,call_type:"eq.incoming",
            select:"id,caller_id,status,started_at,context",limit:"1"});
          if(!Array.isArray(earlier)||earlier.length!==1)return false;
          missed=earlier[0];
          const startedAt=Date.parse(missed.started_at||"");
          if(!Number.isFinite(startedAt)||startedAt>Date.now()||!(missed.status==="missed"||
            missed.status==="ringing"&&isExpiredCall(missed,"ringing")))return false;
          receiptId=phoneCallbackId(chatId,missed.id);
          const [receipt,history]=await Promise.all([
            db("calls",{chat_id:"eq."+String(chatId),id:"eq."+receiptId,call_type:"eq.outgoing",
              status:phoneCallbackReceiptStatuses,select:"id",limit:"1"}),
            db("calls",{chat_id:"eq."+String(chatId),select:"id,caller_id,receiver_id,call_type,status,started_at,context",
              order:"started_at.desc,id.desc",limit:"80"}),
          ]);
          if(!Array.isArray(receipt)||!Array.isArray(history))return reject("phone_state_unavailable");
          if(receipt.length||returnedMissedCallIds(chatId,history).has(String(missed.id)))return reject("callback_already_returned");
        }
        const characterId = missed ? missed.caller_id : encounterId ? await resolveEncounterCharacter?.(chatId, encounterId) : id;
        if(!characterId)return reject("contact_unavailable");
        const character=await getCharacter(characterId);
        if(!isAdult(character)||String(character.name||"").trim().toLocaleLowerCase("ru-RU")==="макс")return reject("contact_unavailable");
        const rows=await db("calls",{chat_id:"eq."+chatId,status:"in.(active,ringing)",select:"id,status,started_at,last_resumed_at",limit:"20"});
        if(!Array.isArray(rows))return reject("phone_state_unavailable");
        // The serialized database snapshot wins over local cache after a
        // different worker completed or declined an older call. Never rewrite
        // a finished call based on an expired copy in this worker.
        for(const [status,cache] of [["active",activeCalls],["ringing",ringingCalls]]){
          const cached=cache.get(chatId);
          if(cached&&!rows.some(row=>row.status===status&&String(row.id)===String(cached.id)))cache.delete(chatId);
        }
        const blocker=rows.find(row=>!isExpiredCall(row,row.status));
        if(blocker)return reject(blocker.status==="ringing"?"answer_incoming":"call_active");
        const openedId=await startCallNow(action==="start"||missed?silentMiniCall(ctx):ctx,characterId,encounterId,missed?phoneCallbackReason(missed.context):null,receiptId);
        return openedId&&activeCalls.get(chatId)?.id===openedId ? true : reject("call_not_started");
      }
      const expected={hold:"active",hangup:"active",accept:"ringing",decline:"ringing",resume:"held"}[action];
      if(!expected)return false;
      const rows=await db("calls",{chat_id:"eq."+chatId,id:"eq."+id,status:"eq."+expected,select:"id,status,caller_id,receiver_id,context,started_at,last_resumed_at",limit:"1"});
      if(!Array.isArray(rows)||rows.length!==1||isExpiredCall(rows[0],expected))return false;
      const cached=expected==="active"?activeCalls.get(chatId):expected==="ringing"?ringingCalls.get(chatId):null;
      if(cached&&String(cached.id)!==String(id))return false;
      const targetCtx=readInterviewCall(rows[0].context)||readSofiaInterviewCall(rows[0].context,String(rows[0].caller_id||rows[0].receiver_id))||giftThanksOpening(rows[0].context,String(rows[0].caller_id))||readSofiaPhoneUpdate(rows[0].context,String(rows[0].caller_id||rows[0].receiver_id))||callbackReasonOf(rows[0].context)!==null
        ? silentMiniCall(ctx) : ctx;
      if(action==="hold")await holdCallNow(targetCtx);
      if(action==="hangup")await hangupNow(targetCtx);
      if(action==="accept")await acceptIncomingCallNow(targetCtx,id);
      if(action==="decline")await declineIncomingCallNow(targetCtx,id);
      if(action==="resume")await resumeHeldCallNow(targetCtx,id);
      const after=await db("calls",{chat_id:"eq."+chatId,id:"eq."+id,select:"status",limit:"1"});
      return Array.isArray(after)&&after[0]?.status===({hold:"held",hangup:"completed",accept:"active",decline:"declined",resume:"active"})[action];
    });
  }

  async function runMiniMessage(ctx, callId, message, expectedLastId, canProceed = () => true) {
    const chatId=ctx.chat.id;
    return enqueueCall(chatId, async () => {
      if(!await canProceed())return false;
      if(typeof message!=="string"||!message.trim()||message.length>2000)return false;
      await expireLocalCall(chatId,"active");
      const rows=await db("calls",{chat_id:"eq."+chatId,id:"eq."+callId,status:"eq.active",select:"id,status,started_at,last_resumed_at,context",limit:"1"});
      if(!Array.isArray(rows)||rows.length!==1||isExpiredCall(rows[0],"active")||isPhoneCallHandedOffToStory(rows[0]))return false;
      const cached=activeCalls.get(chatId);
      if(cached&&String(cached.id)!==String(callId))return false;
      if(!cached){
        const restored=await restoreCall(chatId,"active",callId);
        if(!restored||String(restored.id)!==String(callId))return false;
        activeCalls.set(chatId,restored);
      }
      if(isPhoneCallHandedOffToStory(activeCalls.get(chatId)))return false;
      const latest=await db("call_messages",{call_id:"eq."+callId,select:"id",order:"created_at.desc,id.desc",limit:"1"});
      if(!Array.isArray(latest)||String(latest[0]?.id||"")!==String(expectedLastId||""))return false;
      return handleCallMessageNow(ctx,message.trim(),{mini:true});
    });
  }

  return {
    runMiniMessage,
    runMiniAction,
    recoverActiveGreeting,
    getActiveCallForStory,
    linkActiveCallToStory,
    getActiveCallStoryId,
    updateActiveCallStory,
    isCallActive,
    isCallBusy,
    closeIdleCallUnderLock,
    sendPhoneMenu,
    showHeldCalls,
    holdCall,
    resumeHeldCall,
    startCall,
    initiateIncomingCall,
    acceptIncomingCall,
    declineIncomingCall,
    handleCallMessage,
    hangup,
  };
}
