// Local, deterministic classification. Only closed enums leave this module;
// no excerpt, character name, action detail or user-supplied instruction.
const TEXT = {
  leadup: "флирт или нарастание напряжения",
  invitation: "инициатива одного из героев",
  check: "уточнение желания или границ",
  intimacy: "переход к интимной сцене",
  aftermath: "реакция или разговор после близости",
};
const WORD = "[^\\p{L}\\p{N}]";
const word = pattern => new RegExp(`(?:^|${WORD})(${pattern})(?=$|${WORD})`, "giu");

const INTIMATE = word("секс(?:а|е|ом|у)?|сексуальн[а-яё]+\\s+(?:связ[а-яё]+|близост[а-яё]*|отношени[а-яё]+|сцен[а-яё]+)|интим(?:а|у|е|ом)?|интимн[а-яё]+\\s+(?:близост[а-яё]*|сцен[а-яё]+|связ[а-яё]+)|разврат(?:а|ом|у|е)?|совокуплени[а-яё]+|оргазм(?:а|е|ом|у|ы|ов)?|занял(?:ись|ась|ся)\\s+любовью");
const INTIMATE_TRANSITION = word("занял(?:ись|ась|ся)\\s+(?:сексом|любовью)|вступи[а-яё]+\\s+в\\s+(?:интимную|сексуальную)\\s+связь|переш[а-яё]+\\s+к\\s+(?:сексу|интимной\\s+близости)|(?:был[аи]?|произош[а-яё]+|начал[а-яё]+)\\s+(?:секс|интимная\\s+близость)|секс\\s+(?:начал[а-яё]+|был[аи]?)");
// Direct action verbs catch explicit narration that never names the scene.
const INTIMATE_ACTION = word("мастурбирова(?:л[аи]?|ть)|мастурбиру(?:ет|ют|я)|эякулирова(?:л[аи]?|ть)|эякулиру(?:ет|ют|я)|достиг(?:ла|ли)?\\s+оргазма");
// Anatomy alone (or an ordinary verb on its own) does not identify a scene.
const ANATOMY = word("анус(?:а|е|ом|у)?|вагин[аыоуе]|влагалищ[аеу]|пенис(?:а|е|ом|у)?");
const CONTACT = word("вош[её]л|вошл[аи]|вход(?:ил[аи]?|ить|ит|ят)|встав(?:ил[аи]?|ля(?:л[аи]?|ть|ет|ют))|проник(?:л[аи]|а(?:л[аи]?|ть|ет|ют)|нуть)?");
const CLINICAL = /анализ[а-яё]*|врач[а-яё]*|доктор[а-яё]*|медсестр[а-яё]*|медицин[а-яё]*|осмотр[а-яё]*|катетер[а-яё]*|эндоскоп[а-яё]*|термометр[а-яё]*|датчик[а-яё]*/iu;
const LEADUP = word("флирт(?:а|ом|у|е)?|флиртова[а-яё]+|заигрыва[а-яё]+|заигрыван[а-яё]+|поцелу[а-яё]+|поцелова[а-яё]+|влечени[а-яё]+|искр[а-яё]+\\s+между\\s+ними|романтическ[а-яё]+\\s+(?:свидани[а-яё]+|встреч[а-яё]+)");
const INVITATION = word("давай|предлагаю|предложи[а-яё]*|сделал[аи]?\\s+первый\\s+шаг|взял[аи]?\\s+инициативу");
const CHECK = word("ты\\s+хочешь|ты\\s+не\\s+против|если\\s+тебе\\s+удобно|тебе\\s+комфортно|спросил[аи]?\\s+(?:разрешения|согласия)|обсудил[аи]?\\s+границы|можно\\s+отказаться|попросил[аи]?\\s+остановиться|не\\s+торопись");
const AFTER = word("после\\s+(?:близости|секса|интим[а-яё]*|этого)|потом\\s+(?:они\\s+)?(?:поговорил[аи]?|обсудил[аи]?|замолчал[аи]?)|затем\\s+(?:они\\s+)?(?:поговорил[аи]?|обсудил[аи]?)|наутро|на\\s+следующее\\s+утро");

function positions(text, pattern) {
  return [...text.matchAll(pattern)].map(m => ({ at: m.index + m[0].length - m[1].length, word: m[1] }));
}

function isNarrativeSignal(text, at, cue) {
  const prefix = text.slice(Math.max(0, at - 85), at).split(/[.!?\n]/u).at(-1).trimEnd();
  const suffix = text.slice(at + cue.length, at + cue.length + 36);
  // A denial or a discussion about the word is not an observed intimacy cue.
  return !/(?:^|[^\p{L}])(?:без|нет|про|о|об|слов[оаеу]|термин[аеу]?|тем[аеу]|книг[аеу]\s+о)\s*["«„]?$/iu.test(prefix)
    && !/(?:^|[^\p{L}])не\s+(?:было|будет|про|о|об|хотел[аи]?|хочу|хочет|обсуждал[аи]?|занимал(?:ись|ась|ся)|занял(?:ись|ась|ся))\s*["«„]?$/iu.test(prefix)
    && !/(?:^|[^\p{L}])не(?:\s+(?:стал[аи]?|начал[аи]?|решил[аи]?|хотел[аи]?|буд(?:у|ешь|ет|ем|ете|ут)|нужно|надо|стоит))?$/iu.test(prefix)
    && !/^\s+не\s+(?:было|будет|произош[её]л)/iu.test(suffix);
}

function contextualIntimacy(text) {
  return positions(text, CONTACT).filter(({at, word: cue}) => {
    if (!isNarrativeSignal(text, at, cue)) return false;
    const before = text.slice(Math.max(0, at - 55), at).split(/[.!?;…\n]/u).at(-1);
    const after = text.slice(at + cue.length, at + cue.length + 55).split(/[.!?;…\n]/u)[0];
    const clause = before + cue + after;
    if (CLINICAL.test(clause)
      || /(?:^|[^\p{L}])не\s+(?:(?:стал[аи]?|мог(?:л[аи])?|начал[аи]?|собирал(?:ся|ась|ись))\s+)?(?:[\p{L}]+\s+){0,2}$/iu.test(before)) return false;
    return positions(clause, ANATOMY).length > 0;
  });
}

export function analyzeLearningContent(text) {
  const intimate = positions(text, INTIMATE).filter(x => isNarrativeSignal(text, x.at, x.word));
  const actions = [...positions(text, INTIMATE_ACTION).filter(x => isNarrativeSignal(text, x.at, x.word)), ...contextualIntimacy(text)];
  const romance = positions(text, LEADUP);
  const sexual = intimate.length > 0 || actions.length > 0;
  if (!sexual && !romance.length) return { topic: "other", stages: [] };
  const points = [];
  const transition = [...positions(text, INTIMATE_TRANSITION).filter(x => isNarrativeSignal(text,x.at,x.word)), ...actions]
    .sort((a,b) => a.at-b.at)[0];
  if (romance.length && (!transition || romance[0].at < transition.at)) points.push([romance[0].at, "leadup"]);
  for (const [pattern, stage] of [[INVITATION,"invitation"], [CHECK,"check"]]) {
    const found = positions(text,pattern)[0];
    if (found) points.push([found.at,stage]);
  }
  if (transition) {
    points.push([transition.at,"intimacy"]);
    const later = positions(text,AFTER).find(x => x.at > transition.at);
    if (later) points.push([later.at,"aftermath"]);
  }
  return { topic: sexual ? "sexual" : "romance", stages: points.sort((a,b)=>a[0]-b[0]).map(x=>x[1]) };
}

export function readLearningContent(raw) {
  if (raw == null) return null;
  if (!["other","romance","sexual"].includes(raw.topic) || !Array.isArray(raw.stages) || raw.stages.length > 5
    || raw.stages.some(s => typeof s !== "string" || !Object.hasOwn(TEXT,s)) || new Set(raw.stages).size !== raw.stages.length) {
    throw new Error("Invalid learning content");
  }
  if (raw.topic === "other" && raw.stages.length
    || raw.topic === "romance" && (!raw.stages.includes("leadup") || raw.stages.includes("intimacy") || raw.stages.includes("aftermath"))
    || (raw.stages.includes("aftermath") && (!raw.stages.includes("intimacy") || raw.stages.indexOf("aftermath") < raw.stages.indexOf("intimacy")))) {
    throw new Error("Inconsistent learning content");
  }
  return { topic: raw.topic, stages: [...raw.stages] };
}

export function describeLearningContent(value) {
  const v=readLearningContent(value);
  if (!v) return "Тема: не проверялась. Загрузи пример заново для анализа.";
  const title={sexual:"сексуальная тематика (18+)",romance:"романтика или флирт",other:"сексуальная тематика и флирт не распознаны"}[v.topic];
  return "Тема: " + title + (v.stages.length ? "\nРазвитие: " + v.stages.map(s=>TEXT[s]).join(" → ")
    : v.topic === "sexual" ? "\nЭтапы сцены не распознаны." : "");
}

export function learningContentHint(value) {
  const v=readLearningContent(value);
  if (!v || v.topic !== "sexual" || !v.stages.length) return "";
  return "ОРИЕНТИР ПО СТРУКТУРЕ СЦЕНЫ 18+: " + v.stages.map(s=>TEXT[s]).join(" → ")
    + ". Это подсказка о темпе, а не сценарий. Используй её только если такая тема уже задана в текущей сцене. "
    + "Не повторяй чужой сюжет, не приписывай Максу действия или согласие и не перескакивай через текущий этап.";
}
