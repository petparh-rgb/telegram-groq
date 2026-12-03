const CJK_OR_KANA = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

export function hasCorruptedUnicode(value) {
  const text = String(value || "");
  if (!text.trim()) return false;
  if (CJK_OR_KANA.test(text)) return true;
  return text.split(/\s+/u).some((token) =>
    /[\p{Script=Cyrillic}]/u.test(token)
    && /[\p{Script=Latin}]/u.test(token)
  );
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

function isExplicitlyAuthoredPlayerAction(text, userInstruction, playerName) {
  const normalizedInstruction = normalizeSceneText(userInstruction);
  const normalizedName = normalizeSceneText(playerName);
  if (!normalizedInstruction || !normalizedName) return false;
  const escapedName = escapeRegExp(normalizedName);
  const pattern = new RegExp("(?:^|[^а-я])" + escapedName + "(?:$|[^а-я])[^.!?]{0,50}?" + PLAYER_ACTION_VERBS, "u");
  const instructionHasAction = pattern.test(normalizedInstruction);
  if (!instructionHasAction) return false;
  return pattern.test(text);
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
      + "\\s+(?:(?:был|была|стал|стала|оказался|оказалась)\\s+)?"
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

  const authoredStatePattern = new RegExp(PLAYER_STATE_TERMS, "u");
  const authoredState = instructionSentences.some((sentence) =>
    sentence.includes(normalizedName) && authoredStatePattern.test(sentence)
  );
  if (authoredState) return false;

  return sentences.some((sentence) => {
    // A direct question asks the player instead of deciding their state.
    if (/\?\s*$/u.test(sentence)) return false;
    return subjectStatePattern.test(sentence)
      || genitiveStatePattern.test(sentence);
  });
}

export function getPlayerAgencyViolationRules(answer, playerName = "Макс", scene = "", userInstruction = "") {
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
  const unsupportedPlayerRelationship = new RegExp(
    "(?:(?:роль|статус|отношения|чувства|любовь|любовник\\w*|любовница\\w*|партнер\\w*|партнёр\\w*|парень\\w*|девушка\\w*|муж|жена)[^.!?]{0,70}" + name
    + "|" + name + "[^.!?]{0,70}(?:любовник|любовница|партнер|партнёр|парень|девушка|муж|жена|бывш(?:ий|ая)|влюблен|влюблена)"
    + ")",
    "u"
  ).test(text);
  const unsupportedPlayerState = hasUnsupportedPlayerState(answer, userInstruction, playerName);
  const authored = isExplicitlyAuthoredPlayerAction(text, userInstruction, playerName);
  if (authored) return [];
  return [
    namedPlayerAction && "named_player_action",
    playerSpeechAttribution && "player_speech_attribution",
    namedPlayerParticiple && "named_player_participle",
    namedPlayerDialogue && "named_player_dialogue",
    unsupportedPlayerRelationship && "unsupported_player_relationship",
    unsupportedPlayerState && "unsupported_player_state",
  ].filter(Boolean);
}

export function hasUnsupportedPlayerAction(answer, playerName = "Макс", scene = "", userInstruction = "") {
  return getPlayerAgencyViolationRules(answer, playerName, scene, userInstruction).length > 0;
}

export function getStoryOutputViolation(answer, {
  scene = "",
  characters = [],
  referenceText = "",
  playerName = "Макс",
  userInstruction = "",
} = {}) {
  const absentMentions = findAbsentCharacterPresence(answer, scene, characters);
  if (absentMentions.length) return { type: "absent_character_presence", names: absentMentions };
  const unexpectedLatin = findUnexpectedLatinWords(answer, referenceText);
  if (unexpectedLatin.length) return { type: "unexpected_latin", words: unexpectedLatin };
  const playerAgencyRules = getPlayerAgencyViolationRules(answer, playerName, scene, userInstruction);
  if (playerAgencyRules.length) return { type: "player_agency", rules: playerAgencyRules };
  return null;
}
