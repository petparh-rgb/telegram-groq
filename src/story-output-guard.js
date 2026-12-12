import {isStoryReviewCommentary} from "./story-reply-review.js";
import { resolveCharacterMentions } from "./character-mentions.js";

export function hasCorruptedUnicode(value) {
  const text = String(value ?? "");
  if (!text) return false;

  // Quoted foreign-language dialogue may be intentional. CJK fragments outside
  // quotes and mixed-script words inside a token remain corruption indicators.
  const unquotedText = text.replace(/«[^»]*»|“[^”]*”|"[^"]*"/gu, " ");
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(unquotedText)) return true;
  if (text.split(/\s+/u).some((token) =>
    /[\p{Script=Cyrillic}]/u.test(token)
    && /[\p{Script=Latin}]/u.test(token)
  )) return true;

  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 0xFFFD || code === 0x0000) return true;
    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xDC00 && next <= 0xDFFF)) return true;
      index += 1;
    } else if (code >= 0xDC00 && code <= 0xDFFF) {
      return true;
    }
  }

  return false;
}


function normalizeSceneText(value) {
  return String(value || "").toLowerCase().replace(/ё/g, "е");
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function findExplicitlyAbsentCharacters(scene, characters = []) {
  const text = normalizeSceneText(scene);
  return characters.filter((character) => {
    const name = normalizeSceneText(character?.name).trim().split(/\s+/)[0];
    if (!name || name.length < 3) return false;
    const stem = escapeRegExp(name.replace(/[аяь]$/, ""));
    const inflectedName = stem + "(?:а|у|ом|е|ы|и|ой|ем)?";
    const absentAfterName = new RegExp(
      "(?:^|[^а-я])" + inflectedName + "[^а-я].{0,55}?(?:в этой сцене нет|здесь нет|не присутствует|отсутствует|нет)(?:$|[^а-я])",
      "u"
    );
    const absentBeforeName = new RegExp(
      "(?:нет|отсутствует|не присутствует).{0,45}?(?:^|[^а-я])" + inflectedName + "(?:$|[^а-я])",
      "u"
    );
    return absentAfterName.test(text) || absentBeforeName.test(text);
  }).map((character) => String(character.name));
}

export function findAbsentCharacterPresence(answer, scene, characters = []) {
  const normalizedAnswer = normalizeSceneText(answer);
  return findExplicitlyAbsentCharacters(scene, characters).filter((name) => {
    const firstName = normalizeSceneText(name).trim().split(/\s+/)[0];
    const stem = escapeRegExp(firstName.replace(/[аяь]$/, ""));
    const inflectedName = stem + "(?:а|у|ом|е|ы|и|ой|ем)?";
    const appearsAsActor = new RegExp(
      "(?:^|[^а-я])" + inflectedName
      + ".{0,18}?(?:сел|села|сидит|стоит|находится|лежит)(?:$|[^а-я])",
      "u"
    );
    const appearsAtEnd = new RegExp(
      "(?:вошел|вошла|пришел|пришла|подошел|подошла|появился|появилась|присоединился|присоединилась|сел|села|сидит|стоит|находится|лежит)\\s+(?:к ним|рядом|сюда|в кафе|в комнату|в зал)?[^.!?]{0,30}?(?:^|[^а-я])" + inflectedName + "(?:$|[^а-я])",
      "u"
    );
    const entersBeforeName = new RegExp(
      "(?:^|[^а-я])(?:вошел|вошла|пришел|пришла|подошел|подошла|появился|появилась|присоединился|присоединилась)\\s+(?:в кафе\\s+|в комнату\\s+|в зал\\s+)?" + inflectedName + "(?:$|[^а-я])",
      "u"
    );
    const speaksAsCharacter = new RegExp(
      "(?:^|\\n)\\s*"+inflectedName+"\\s*:",
      "u"
    );
    return appearsAsActor.test(normalizedAnswer)
      || appearsAtEnd.test(normalizedAnswer)
      || speaksAsCharacter.test(normalizedAnswer);
  });
}

export function findUnexpectedLatinWords(answer, referenceText = "") {
  const reference = normalizeSceneText(referenceText);
  return [...new Set(String(answer || "").match(/[A-Za-z]{2,}/g) || [])]
    .filter((word) => !reference.includes(word.toLowerCase()) && !/^[A-Z]{2,5}$/.test(word));
}

const PLAYER_ACTION_VERBS = "(?:обнимает|обнял|обняла|обняли|целует|поцеловал|поцеловала|поцеловали|сказал|сказала|сказали|говорит|говорил|говорила|ответил|ответила|ответили|отвечает|отвечал|отвечала|спрашивает|спрашивал|спрашивала|добавляет|добавил|добавила|подчеркивает|подчеркнул|подчеркнула|произносит|произнес|произнесла|замечает|заметил|заметила|шепчет|прошептал|прошептала|кричит|крикнул|крикнула|подошел|подошла|подошли|взял|взяла|взяли|прикоснулся|прикоснулась|улыбнулся|улыбнулась|улыбнулись|улыбается|чувствует|почувствовал|почувствовала|понимал|понял|подумал|решил|согласился|согласилась|поднял|подняла|кивнул|кивнула|обернулся|обернулась|посмотрел|посмотрела|смотрит|знал|знала|считал|считала|хотел|хотела|любил|любила|ревновал|ревновала|вспомнил|вспомнила|отводя|глядя|чувствуя|понимая|готовясь|улыбаясь|смеясь)";

function isExplicitlyAuthoredPlayerSpeech(answer, userInstruction, playerName) {
  const name = escapeRegExp(normalizeSceneText(playerName));
  const output = normalizeSceneText(answer);
  const instruction = normalizeSceneText(userInstruction);
  if (!name || !output || !instruction) return false;
  const labelledLines = [...output.matchAll(new RegExp("(?:^|\\n)\\s*" + name + "\\s*:\\s*([^\\n]{1,300})", "gu"))]
    .map((match) => match[1].trim());
  if (labelledLines.length) return labelledLines.every((line) => instruction.includes(line));
  const quotedSpeech = [...output.matchAll(new RegExp(
    "(?:^|[^а-я])" + name + "(?:а|у|ом|е)?[^.!?]{0,40}?(?:сказал|сказала|говорит|говорил|говорила|ответил|ответила|произнес|произнесла|спросил|спросила)[^«“]{0,12}[«“]([^»”]{1,300})[»”]",
    "gu"
  ))].map((match) => match[1].trim());
  return quotedSpeech.length > 0 && quotedSpeech.every((phrase) => instruction.includes(phrase));
}

function getNamedPlayerActionVerbs(text, playerName, allowFirstPerson = false, characters = []) {
  const normalized = normalizeSceneText(text);
  const normalizedName = escapeRegExp(normalizeSceneText(playerName));
  if (!normalized || !normalizedName) return [];
  const verbs = [];
  const otherCharacterPatterns = characters
    .filter((character) => normalizeSceneText(character?.name) !== normalizeSceneText(playerName))
    .map((character) => {
      const firstName = normalizeSceneText(character?.name).trim().split(/\s+/)[0];
      if (!firstName || firstName.length < 3) return null;
      const stem = escapeRegExp(firstName.replace(/[аяь]$/, ""));
      return new RegExp("(?:^|[^а-я])" + stem + "(?:а|я|у|ю|ом|ем|е|ы|и|ой)?\\s+(?:" + PLAYER_ACTION_VERBS + ")", "u");
    })
    .filter(Boolean);
  for (const sentence of normalized.split(/(?<=[.!?])\s+|[;\n]+/u)) {
    const namePattern = new RegExp("(?:^|[^а-я])" + normalizedName + "(?:а|у|ом|е)?(?:$|[^а-я])", "u");
    const named = namePattern.exec(sentence);
    let tail = "";
    if (named) tail = sentence.slice(named.index + named[0].length);
    else if (allowFirstPerson) {
      const firstPerson = /(?:^|[^а-я])(?:я|мной|мне)\s+/u.exec(sentence);
      if (!firstPerson) continue;
      tail = sentence.slice(firstPerson.index + firstPerson[0].length);
    } else continue;
    let cutAt = tail.length;
    for (const pattern of otherCharacterPatterns) {
      const match = pattern.exec(tail);
      if (match && match.index < cutAt) cutAt = match.index;
    }
    const matcher = new RegExp(PLAYER_ACTION_VERBS, "gu");
    for (const match of tail.slice(0, cutAt).matchAll(matcher)) verbs.push(match[0]);
  }
  return verbs;
}
function isExplicitlyAuthoredPlayerAction(text, userInstruction, playerName, characters = []) {
  const authored = getNamedPlayerActionVerbs(userInstruction, playerName, true, characters);
  const generated = getNamedPlayerActionVerbs(text, playerName, false, characters);
  return generated.length > 0 && generated.every((verb) => authored.includes(verb));
}

const PLAYER_STATE_TERMS = "(?:ревнует|ревновал|ревновала|ревность|обижен|обижена|обиделся|обиделась|злится|злился|злилась|сердится|сердился|сердилась|боится|боялся|боялась|рад|рада|радуется|расстроен|расстроена|расстроился|расстроилась|смущен|смущена|смущается|смущался|смущалась|чувствует|чувствовал|чувствовала|думает|думал|думала|понимает|понимал|понимала|знает|знал|знала|хочет|хотел|хотела|желает|желал|желала|готов|готова|согласен|согласна|согласился|согласилась|наслаждается|наслаждался|наслаждалась|доволен|довольна|испытывает|надеется|надеялся|надеялась|мечтает|мечтал|мечтала)";

function hasUnsupportedPlayerState(answer, userInstruction, playerName) {
  const text = normalizeSceneText(answer);
  const instruction = normalizeSceneText(userInstruction);
  const normalizedName = normalizeSceneText(playerName);
  if (!text || !normalizedName) return false;

  const name = escapeRegExp(normalizedName);
  // A character's spoken claim about Max is not narrator-established state.
  // Remove quoted dialogue and clearly attributed reported speech before
  // checking whether narration assigns Max an internal state.
  const narratorText = text
    .replace(/[«“„"][^»””"]*[»””"]/gu, " ")
    .split(/\n+/u)
    .filter((line) => !/^\s*[—–-]\s*/u.test(line))
    .join("\n")
    .split(/(?<=[.!?])\s+/u)
    .filter((sentence) => !/(?:^|[^а-яё])(?:сказал[аои]?|говорил[аи]?|ответил[аои]?|спросил[аои]?|произнес[лаи]?|заметил[аои]?|добавил[аои]?|утверждал[аи]?|считал[аи]?|пошутил[аои]?|усмехнул[аои]?|процедил[аои]?)(?=$|[^а-яё])[^.!?]{0,180}(?:^|[^а-яё])(?:макс|макса|максу|максом)(?=$|[^а-яё])/u.test(sentence))
    .join(" ");
  const sentences = narratorText.split(/(?<=[.!?])\s+|\n+/u);
  const instructionSentences = instruction.split(/(?<=[.!?])\s+|\n+/u);

  // Only treat a state as the player's when the player is the grammatical
  // subject of that state. Do not scan the rest of a sentence: it may describe
  // another character's feelings after mentioning Max.
  const subjectStatePattern = new RegExp(
    "(?:^|[^а-я])" + name
      + "(?:\\s*,?\\s*(?:явно|очевидно|сильно|немного|уже|все еще|тоже|сам|действительно)){0,3}"
      + "\\s+(?:не\\s+)?(?:(?:был|была|стал|стала|оказался|оказалась)\\s+)?"
      + PLAYER_STATE_TERMS,
    "u"
  );

  // A character may interpret or guess Max's feelings ("чувствуя его ревность").
  // Such indirect possessive phrasing is not an objective narrator assertion and
  // must not be treated as Max's confirmed state. Direct subject/genitive forms below remain blocked.

  // Explicit genitive constructions are unambiguous ("ревность Макса",
  // "Макса охватила ревность") and remain blocked.
  const genitiveStatePattern = new RegExp(
    "(?:ревность|обида|злость|страх|радость|чувства|желание|готовность|согласие|удовольствие|возбуждение|волнение|раздражение|интерес)\\s+(?:макса|"
      + name + "(?:а|у|ом|е)?)"
      + "|(?:^|[^а-я])" + name + "(?:а|у|ом|е)?\\s+(?:охватил|охватила|переполнял|переполняла|испытывал|испытывала)\\s+"
      + "(?:ревность|обида|злость|страх|радость|волнение|раздражение)",
    "u"
  );

  const getAuthoredStateClaims = (sentencesToCheck) => {
    const claims = new Set();
    for (const sentence of sentencesToCheck) {
      if (!sentence.includes(normalizedName)) continue;
      const matcher = new RegExp(PLAYER_STATE_TERMS, "gu");
      for (const match of sentence.matchAll(matcher)) {
        const prefix = sentence.slice(0, match.index);
        const negated = /(?:не|никогда не)\s*$/u.test(prefix);
        claims.add(match[0] + ":" + (negated ? "negated" : "positive"));
      }
    }
    return claims;
  };
  const authoredStateClaims = getAuthoredStateClaims(instructionSentences);

  return sentences.some((sentence) => {
    if (/\?\s*$/u.test(sentence)) return false;
    if (!subjectStatePattern.test(sentence) && !genitiveStatePattern.test(sentence)) return false;
    const matcher = new RegExp(PLAYER_STATE_TERMS, "gu");
    for (const match of sentence.matchAll(matcher)) {
      const prefix = sentence.slice(0, match.index);
      const negated = /(?:не|никогда не)\s*$/u.test(prefix);
      if (!authoredStateClaims.has(match[0] + ":" + (negated ? "negated" : "positive"))) return true;
    }
    if (genitiveStatePattern.test(sentence)) {
      const terms = /(?:ревность|обида|злость|страх|радость|чувства|желание|готовность|согласие|удовольствие|возбуждение|волнение|раздражение|интерес)/gu;
      for (const match of sentence.matchAll(terms)) if (!instruction.includes(match[0])) return true;
    }
    return false;
  });}

export function getPlayerAgencyViolationRules(answer, playerName = "Макс", scene = "", userInstruction = "", characters = []) {
  const text = normalizeSceneText(answer);
  const name = escapeRegExp(normalizeSceneText(playerName));
  const namedPlayerAction = new RegExp(
    "(?:^|[^а-я])" + name
      + "(?:\\s+(?:сам|сама|тихо|медленно|быстро|сразу|вдруг|осторожно|неожиданно)){0,3}"
      + "\\s+" + PLAYER_ACTION_VERBS,
    "u"
  ).test(text);
  // Catch player-authored dialogue embedded in prose, e.g. "— ... — отвечает Макс"
  // and explicit speech attributions such as "Макс спрашивает" / "Макс добавляет".
  const playerSpeechAttribution = new RegExp(
    "(?:^|[^а-я])" + name
      + "(?:\\s*,?\\s*(?:который|которая|сам|сама)){0,1}"
      + "\\s+(?:говорит|говорил|говорила|отвечает|отвечал|отвечала|спрашивает|спрашивал|спрашивала|добавляет|добавил|добавила|подчеркивает|подчеркнул|подчеркнула|произносит|произнес|произнесла|замечает|заметил|заметила|шепчет|прошептал|прошептала|кричит|крикнул|крикнула)",
    "u"
  ).test(text);
  // Participial actions are also authored actions when Max is their subject.
  const namedPlayerParticiple = new RegExp(
    "(?:^|[^а-я])" + name
      + "\\s*,?\\s+(?:не\\s+)?(?:отводя|глядя|чувствуя|понимая|готовясь|улыбаясь|смеясь)\\b",
    "u"
  ).test(text);
  const namedPlayerDialogue = new RegExp("(?:^|\\n)\\s*" + name + "\\s*:", "u").test(text);
  const explicitlyAuthoredSpeech = isExplicitlyAuthoredPlayerSpeech(answer, userInstruction, playerName);
  const relationshipNarration = text
    .replace(/[«“„"][^»””"]*[»””"]/gu, " ")
    .split(/\n+/u)
    .filter((line) => !/^\s*[—–-]\s*/u.test(line))
    .join(" ");
  const unsupportedPlayerRelationship = new RegExp(
    "(?:роль|статус)\\s+" + name + "(?:а|у|ом|е)?\\s+как\\s+(?:любовник\\w*|любовниц\\w*|партнер\\w*|партнёр\\w*|парень\\w*|девушк\\w*|муж\\w*|жен\\w*)[^.!?]{0,55}?(?:был\\w*|была\\w*|стал\\w*|стала\\w*|являл\\w*|оказал\\w*|оставал\\w*)"
      + "|(?:^|[^а-я])" + name + "(?:а|у|ом|е)?\\s+(?:стал\\w*|стала|перестал\\w*|перестала|оказал\\w*)\\s+(?:бывш\\w*|любовник\\w*|любовниц\\w*|партнер\\w*|партнёр\\w*|парень\\w*|девушк\\w*|муж\\w*|жен\\w*)",
    "u"
  ).test(relationshipNarration);
  // Relationship status is validated by the contextual scene verifier using
  // saved global relationship rules. A proximity regex here confuses known
  // baseline facts with newly invented status changes.
  const unsupportedPlayerState = hasUnsupportedPlayerState(answer, userInstruction, playerName);
  const authored = isExplicitlyAuthoredPlayerAction(text, userInstruction, playerName, characters);
  // One authored action must never whitelist other actions or states in the same reply.
  return [
    namedPlayerAction && !authored && "named_player_action",
    playerSpeechAttribution && !explicitlyAuthoredSpeech && "player_speech_attribution",
    namedPlayerDialogue && !explicitlyAuthoredSpeech && "named_player_dialogue",
    namedPlayerParticiple && !authored && "named_player_participle",
    unsupportedPlayerRelationship && "unsupported_player_relationship",
    unsupportedPlayerState && "unsupported_player_state",
  ].filter(Boolean);
}

export function hasUnsupportedPlayerAction(answer, playerName = "Макс", scene = "", userInstruction = "") {
  return getPlayerAgencyViolationRules(answer, playerName, scene, userInstruction).length > 0;
}


function buildIdentityRoster(characters = [], playerName = "Макс") {
  const registered = (Array.isArray(characters) ? characters : [])
    .filter((character) => character?.name)
    .map((character, index) => ({
      ...character,
      id: String(character.id || "__character_" + index),
    }));
  registered.push({ id: "__player__", name: String(playerName || "Макс") });
  return registered;
}

export function findCharacterIdentityConflicts(answer, characters = [], playerName = "Макс") {
  const roster = buildIdentityRoster(characters, playerName);
  const conflicts = [];
  const pattern = /([\p{Lu}][\p{L}-]{2,})\s*\(\s*([\p{Lu}][\p{L}-]{2,})\s*\)/gu;
  for (const match of String(answer || "").matchAll(pattern)) {
    const first = resolveCharacterMentions(match[1], roster).mentions;
    const second = resolveCharacterMentions(match[2], roster).mentions;
    const firstIds = new Set(first.map((item) => item.id));
    const secondIds = new Set(second.map((item) => item.id));
    if (!firstIds.size && !secondIds.size) continue;
    if (firstIds.size !== 1 || secondIds.size !== 1
      || [...firstIds][0] !== [...secondIds][0]) {
      const canonical = second[0]?.name || first[0]?.name || "реестр персонажей";
      const unknown = first[0]?.name && !second[0]?.name ? match[2] : match[1];
      conflicts.push(unknown + " → " + canonical);
    }
  }
  return [...new Set(conflicts)];
}


const NON_SPEAKER_LABELS = new Set([
  "важно", "примечание", "сцена", "ответ", "итог", "план", "события",
  "мысли", "описание", "пользователь", "система", "assistant", "user",
]);

export function findUnknownSpeakerLabels(answer, characters = [], playerName = "Макс", trustedContext = "") {
  const roster = buildIdentityRoster(characters, playerName);
  const unknown = [];
  const pattern = /^\s*(?:\*\*)?([\p{Lu}][\p{L}-]{2,})(?:\*\*)?\s*:\s*\S/gmu;
  for (const match of String(answer || "").matchAll(pattern)) {
    const label = match[1];
    if (NON_SPEAKER_LABELS.has(label.toLocaleLowerCase("ru-RU"))) continue;
    const escapedLabel = escapeRegExp(normalizeSceneText(label));
    const trustedNamePattern = new RegExp("(?:^|[^а-яё])" + escapedLabel + "(?:$|[^а-яё])", "u");
    if (trustedNamePattern.test(normalizeSceneText(trustedContext))) continue;
    const resolution = resolveCharacterMentions(label, roster);
    if (resolution.mentions.length !== 1 || resolution.ambiguous.length) {
      unknown.push(label);
    }
  }
  return [...new Set(unknown)];
}

export function getStoryOutputViolation(answer, {
  scene = "",
  characters = [],
  referenceText = "",
  playerName = "Макс",
  userInstruction = "",
} = {}) {
  if (isStoryReviewCommentary(answer)) return { type: "review_commentary" };
  const absentMentions = findAbsentCharacterPresence(answer, scene, characters);
  const identityConflicts = findCharacterIdentityConflicts(answer, characters, playerName);
  const unknownSpeakers = findUnknownSpeakerLabels(answer, characters, playerName, [scene, userInstruction].join("\n"));
  if (unknownSpeakers.length) return { type: "unknown_character_identity", names: unknownSpeakers };
  if (identityConflicts.length) return { type: "character_identity", names: identityConflicts };
  if (absentMentions.length) return { type: "absent_character_presence", names: absentMentions };
  const unexpectedLatin = findUnexpectedLatinWords(answer, referenceText);
  if (unexpectedLatin.length) return { type: "unexpected_latin", words: unexpectedLatin };
  const playerAgencyRules = getPlayerAgencyViolationRules(answer, playerName, scene, userInstruction, characters);
  if (playerAgencyRules.length) return { type: "player_agency", rules: playerAgencyRules };
  return null;
}
