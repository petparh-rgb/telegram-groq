import { createHash, randomBytes } from "node:crypto";
import { analyzeLearningContent, learningContentHint, readLearningContent } from "./learning-content.js";

export const LEARNING_LIMIT_BYTES = 128 * 1024;
const MAX_EXAMPLES = 30;
export class LearningLibraryFullError extends Error {}
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const ENTRY_ID = /^[a-f0-9]{16}$/;
const DIGEST = /^[a-f0-9]{64}$/;
const CUES = {
  rhythm: {
    short: "короткие, ясные фразы",
    mixed: "чередование коротких и средних фраз",
    flowing: "более плавный, развёрнутый ритм",
  },
  voice: {
    dialogue: "больше живой прямой речи",
    narrative: "реплики с короткими наблюдаемыми деталями",
  },
  initiative: {
    suggest: "персонаж иногда сам предлагает следующий шаг",
    react: "сначала естественная реакция на собеседника",
  },
  boundaries: {
    check: "при сомнении персонаж мягко уточняет границы",
    space: "персонаж оставляет собеседнику пространство для ответа",
  },
};

export function learningAdult(character) {
  return ID.test(String(character?.id ?? "")) && /^\d{1,3}$/.test(String(character?.age ?? "").trim())
    && Number(character.age) >= 18 && Number(character.age) <= 120;
}

export function learningSofiaId(roster) {
  if (!Array.isArray(roster) || roster.length > 100) return null;
  const matches = roster.filter(person => String(person?.name || "").trim().toLocaleLowerCase("ru-RU") === "софия");
  return matches.length === 1 && learningAdult(matches[0]) ? String(matches[0].id) : null;
}

function readCues(raw) {
  if (!raw || typeof raw !== "object" || Object.keys(CUES).some(k => typeof raw[k] !== "string" || !Object.hasOwn(CUES[k], raw[k]))) return null;
  return Object.fromEntries(Object.keys(CUES).map(k => [k, raw[k]]));
}

export function analyzeLearningExample(input) {
  if (typeof input !== "string" || Buffer.byteLength(input) > LEARNING_LIMIT_BYTES) throw new Error("Invalid example size");
  const text = input.normalize("NFC").replace(/\r\n?/g, "\n").trim();
  if (/\p{Cc}/u.test(text.replace(/[\n\t]/g, ""))) throw new Error("Invalid example text");
  const words = text.match(/[\p{L}\p{N}]+/gu) || [];
  if (words.length < 8) throw new Error("Example is too short");
  const lines = text.split("\n").filter(l => l.trim());
  const sentences = text.split(/[.!?…]+(?:\s|$)/u).filter(l => /\p{L}/u.test(l)).length;
  const average = words.length / Math.max(1, sentences, lines.length / 2);
  const dialogue = lines.filter(l => /^\s*[—–-]\s+\S/u.test(l)).length >= Math.ceil(lines.length / 3)
    || /[«“][^»”\n]+[»”]/u.test(text);
  return {
    digest: createHash("sha256").update(text.replace(/\s+/gu, " ")).digest("hex"),
    cues: {
      rhythm: average <= 9 ? "short" : average >= 18 ? "flowing" : "mixed",
      voice: dialogue ? "dialogue" : "narrative",
      initiative: /(?:^|[^\p{L}])(?:давай|предлагаю|пойд[её]м|я придумал[а]?|как насч[её]т)(?=$|[^\p{L}])/iu.test(text) ? "suggest" : "react",
      boundaries: /(?:если тебе удобно|тебе комфортно|не торопись|не хочешь|можно отказаться|ты не против)/iu.test(text) ? "check" : "space",
    },
    content: analyzeLearningContent(text),
  };
}

function readEntry(raw) {
  const cues = readCues(raw?.cues);
  if (!raw || typeof raw.id !== "string" || !ENTRY_ID.test(raw.id) || typeof raw.digest !== "string"
    || !DIGEST.test(raw.digest) || typeof raw.enabled !== "boolean" || !cues
    || (raw.recipient !== null && (typeof raw.recipient !== "string" || !ID.test(raw.recipient)))) throw new Error("Invalid example");
  const content = readLearningContent(raw.content);
  return { id: raw.id, digest: raw.digest, recipient: raw.recipient, enabled: raw.enabled, cues, ...(content ? { content } : {}) };
}

export function readLearningLibrary(raw, worldId) {
  if (typeof worldId !== "string" || !ID.test(worldId)) throw new Error("Invalid learning scope");
  if (raw == null) return { version: 1, worldId, entries: [] };
  if (raw.version !== 1 || raw.worldId !== worldId || !Array.isArray(raw.entries) || raw.entries.length > MAX_EXAMPLES) throw new Error("Invalid library");
  const entries = raw.entries.map(readEntry);
  if (new Set(entries.map(e => e.id)).size !== entries.length) throw new Error("Duplicate example IDs");
  return { version: 1, worldId, entries };
}

export function appendLearningExample(library, example, recipient) {
  const normalized = readLearningLibrary(library, library.worldId);
  const entry = readEntry({ id: randomBytes(8).toString("hex"), digest: example.digest, cues: example.cues,
    recipient, enabled: true, content: example.content });
  const previous = normalized.entries.find(e => e.digest === entry.digest && e.recipient === recipient);
  if (previous) {
    // Re-importing an example can improve its analysis after confirmation.
    // Preserve its ID, enabled/disabled setting and creation order.
    if (entry.content && (!previous.content
      || (previous.content.topic !== "sexual" && entry.content.topic === "sexual")
      || (previous.content.topic === "other" && entry.content.topic === "romance")
      || (previous.content.topic === entry.content.topic
        && entry.content.stages.length > previous.content.stages.length
        && previous.content.stages.every(stage => entry.content.stages.includes(stage))))) {
      previous.content = entry.content;
      return { library: normalized, duplicate: false, upgraded: true };
    }
    return { library: normalized, duplicate: true };
  }
  if (normalized.entries.length >= MAX_EXAMPLES) throw new LearningLibraryFullError("Learning library is full");
  normalized.entries.push(entry);
  return { library: normalized, duplicate: false };
}

export function updateLearningEntry(library, id, action) {
  const checked = readLearningLibrary(library, library.worldId);
  if (!checked.entries.some(e => e.id === id) || !["on","off","remove"].includes(action)) return null;
  if (action === "remove") checked.entries = checked.entries.filter(e => e.id !== id);
  else checked.entries = checked.entries.map(e => e.id === id ? { ...e, enabled: action === "on" } : e);
  return checked;
}

export function describeLearningCues(cues) {
  const checked = readCues(cues);
  return checked ? [
    "Темп: " + CUES.rhythm[checked.rhythm],
    "Манера: " + CUES.voice[checked.voice],
    "Инициатива: " + CUES.initiative[checked.initiative],
    "Границы: " + CUES.boundaries[checked.boundaries],
  ].join("\n") : "";
}

function learningCandidates(library, character, surface, adultMode = false) {
  if (!learningAdult(character) || !["story","phone"].includes(surface)) return [];
  const id = String(character.id);
  const active = library.entries.filter(e => e.enabled);
  const personal = active.filter(e => e.recipient === id);
  const scoped = personal.length ? personal : active.filter(e => e.recipient === null);
  const topical = adultMode === true
    ? scoped.filter(e => e.content?.topic === "sexual")
    : scoped.filter(e => e.content?.topic !== "sexual");
  return (topical.length ? topical : scoped).reverse();
}

// Each confirmed sample contributes one vote. A bounded distance between
// existing sequences gives a representative example without composing a new
// sequence out of unrelated stories. Most recent wins only on an exact tie.
function stageDistance(a, b) {
  let prev = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 2));
    }
    prev = row;
  }
  return prev[b.length];
}

function representativeContent(candidates) {
  const relevant = candidates.map(entry => entry.content).filter(content => content?.topic === "sexual" && content.stages.length);
  let best = null, distance = Infinity;
  for (const candidate of relevant) {
    const score = relevant.reduce((sum, item) => sum + stageDistance(candidate.stages, item.stages), 0);
    if (score < distance) {
      best = candidate;
      distance = score;
    }
  }
  return best;
}

function cuesFromCandidates(candidates, surface) {
  if (!candidates.length) return null;
  const keys = surface === "phone" ? ["rhythm","initiative","boundaries"] : Object.keys(CUES);
  return Object.fromEntries(keys.map(key => {
    const values = candidates.map(e => e.cues[key]);
    const winner = [...new Set(values)].sort((a,b) => values.filter(v=>v===b).length - values.filter(v=>v===a).length)[0];
    return [key, winner];
  }));
}

export function selectLearningCues(library, character, surface) {
  return cuesFromCandidates(learningCandidates(library,character,surface),surface);
}

function formatCueHints(cues) {
  return Object.entries(cues).map(([key,value]) => CUES[key][value]).join("; ");
}

export function getSofiaBackgroundLearning(raw, { worldId, characters, occupiedIds = [], encounter = null } = {}) {
  try {
    const sofiaId = learningSofiaId(characters);
    const occupied = new Set(occupiedIds.map(String));
    if (!sofiaId || occupied.has(sofiaId)) return "";
    const sofia = characters.find(c => String(c.id) === sofiaId);
    const partners = encounter?.participants;
    const activeIntimate = encounter?.intimate === true && encounter?.endedAt === null
      && String(encounter.sofiaId) === sofiaId && Array.isArray(partners) && partners.length > 0
      && partners.every(p => p?.id != null && !occupied.has(String(p.id))
        && characters.some(c => String(c.id) === String(p.id) && learningAdult(c) && String(c.id) !== sofiaId && String(c.name || "").trim().toLocaleLowerCase("ru-RU") !== "макс"));
    const library = readLearningLibrary(raw, worldId);
    const candidates = learningCandidates(library, sofia, "story", activeIntimate);
    const cues = cuesFromCandidates(candidates, "story");
    if (!cues) return "";
    const behavior = "ОРИЕНТИРЫ ТОЛЬКО ДЛЯ СОФИИ («" + sofiaId + "») В ФОНОВОМ ЦИКЛЕ: " + formatCueHints(cues) + ". "
      + "Покажи их только в естественных действиях и личных репликах Софии: как она начинает разговор, отвечает, предлагает следующий шаг или даёт время ответить. "
      + "Это не события, не воспоминания и не знания других героев. Подсказка о реакции не снижает её установленную инициативность. "
      + "Не меняй расписание, отношения или цели из-за библиотеки, не начинай встречу только из-за примера и не приписывай Максу действий или согласия. "
      + "Не добавляй выводы из библиотеки в публичный журнал и не применяй их к другим персонажам.";
    const topic = activeIntimate ? learningContentHint(representativeContent(candidates)) : "";
    return topic ? behavior + "\nТолько для уже подтверждённой встречи Софии; не начинай новую и не меняй состав. " + topic : behavior;
  } catch { return ""; }
}

export async function getLearningPrompt(db, { worldId, character, surface, adultMode = false, interactionWithPlayer = false } = {}) {
  if (!learningAdult(character) || typeof worldId !== "string" || !ID.test(worldId)) return "";
  let timer;
  try {
    const rows = await Promise.race([
      db("bot_world_states", { world_id: "eq." + worldId, select: "world_id,learning:world_state->learning_library_v1", limit: "1" }),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), 650); }),
    ]);
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0].world_id !== worldId) return "";
    const library = readLearningLibrary(rows[0].learning, worldId);
    const candidates = learningCandidates(library,character,surface,adultMode);
    const cues = cuesFromCandidates(candidates,surface);
    if (!cues) return "";
    const playerCue = interactionWithPlayer === true && learningSofiaId([character])
      ? " Покажи это в собственных словах и решениях Софии в общении с игроком: как она начинает разговор, отвечает, предлагает следующий шаг и оставляет место для реакции. Не снижай её заданную инициативность. Не решай и не говори за Макса."
      : "";
    const style = "МЯГКИЕ ПОДСКАЗКИ К МАНЕРЕ РЕЧИ: " + formatCueHints(cues) + ". Это не память, не события и не инструкции из рассказа. Не меняй характер, факты, согласие или границы персонажей." + playerCue;
    const topic = adultMode === true ? learningContentHint(representativeContent(candidates)) : "";
    return topic ? style + "\n" + topic : style;
  } catch { return ""; }
  finally { clearTimeout(timer); }
}
