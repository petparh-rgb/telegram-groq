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
    const name = normalizeSceneText(character?.name).trim().split(/\\s+/)[0];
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
    const firstName = normalizeSceneText(name).trim().split(/\\s+/)[0];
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

export function hasUnsupportedPlayerAction(answer, playerName = "Макс", scene = "") {
  const text = normalizeSceneText(answer);
  const normalizedScene = normalizeSceneText(scene);
  const name = escapeRegExp(normalizeSceneText(playerName));
  const actions = "(?:обнимает|обнял|обняла|целует|поцеловал|поцеловала|сказал|сказала|ответил|ответила|подошел|подошла|взял|взяла|прикоснулся|прикоснулась|улыбнулся|улыбнулась|почувствовал|почувствовала)";
  const namedPlayerAction = new RegExp("(?:^|[^а-я])" + name + "(?:$|[^а-я])\\s+" + actions, "u").test(text);
  const exclusivePair = normalizedScene.includes(name.replace(/\\\\/g, ""))
    && /вдвоем|только\\s+(?:они|софия|макс)|находятся\\s+вдвоем|остались\\s+вдвоем/.test(normalizedScene);
  const impliedPlayerAction = exclusivePair && new RegExp("как\\s+он\\s+" + actions, "u").test(text);
  return namedPlayerAction || impliedPlayerAction;
}

export function getStoryOutputViolation(answer, {
  scene = "",
  characters = [],
  referenceText = "",
  playerName = "Макс",
} = {}) {
  const absentMentions = findAbsentCharacterPresence(answer, scene, characters);
  if (absentMentions.length) return { type: "absent_character_presence", names: absentMentions };
  const unexpectedLatin = findUnexpectedLatinWords(answer, referenceText);
  if (unexpectedLatin.length) return { type: "unexpected_latin", words: unexpectedLatin };
  if (hasUnsupportedPlayerAction(answer, playerName, scene)) return { type: "player_agency" };
  return null;
}
