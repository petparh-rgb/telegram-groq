import { createHash } from "node:crypto";
import { resolveCharacterMentions } from "./character-mentions.js";
import { CITY_LOCATIONS, getCityLocation, isNegotiatedCityRoom } from "./city-navigation.js";

export const PRIVATE_ENCOUNTER_ZONES = Object.freeze(CITY_LOCATIONS.filter(place => (place.private && place.id !== "home" && !isNegotiatedCityRoom(place.id)) || place.id === "clubrestroom"));
const zoneIds = new Set(PRIVATE_ENCOUNTER_ZONES.map(place => place.id));
export const privateEncounterZone = id => zoneIds.has(id) ? id : "";
const nameKey = person => String(person.name || "").trim().toLocaleLowerCase("ru-RU");

export const isHomeEncounterZone = id => getCityLocation(id)?.parent === "home";

export function isMaxAtWork(locationId) {
  const location = getCityLocation(locationId);
  return location?.id === "office" || location?.parent === "office";
}

function zoneName(id) {
  const place = getCityLocation(id);
  const parent = getCityLocation(place.parent || (id.startsWith("club") ? "nightclub" : null));
  return parent ? parent.name + " · " + place.name : place.name;
}

export function recentEncounterVariety(history) {
  if (!Array.isArray(history)) return [];
  return history.filter(event => privateEncounterZone(event.zoneId) && Array.isArray(event.participants) &&
    event.participants.length > 0 && event.endedAt).slice(-5).map(event => {
    const place = getCityLocation(event.zoneId);
    return {
      zone_id: place.id,
      building_id: place.parent || (place.id.startsWith("club") ? "nightclub" : place.id),
      other_participants: event.participants.length,
    };
  });
}

function adultActors(characters) {
  return new Map(characters.filter(person => {
    const age = String(person.age ?? "").trim();
    return person.id && /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 120 && nameKey(person) !== "макс";
  }).map(person => [String(person.id), person]));
}

function sceneFacts(scene, zoneId, participantIds) {
  const sceneIds = Array.isArray(scene?.participant_ids) && scene.participant_ids.length === participantIds.length
    ? scene.participant_ids.map(String).sort() : [];
  const exactScene = scene?.zone_id === zoneId && participantIds.every((id, i) => id === sceneIds[i]);
  const summary = exactScene && typeof scene.summary === "string" ? scene.summary.replace(/\s+/g, " ").trim().slice(0, 360) : "";
  const intimate = Boolean(summary && scene.consent === true && ["ongoing", "finished"].includes(scene.intimacy));
  return { summary, intimate };
}

export function findSofiaLearningEncounter(history, scene, cityAt) {
  if (scene?.intimacy !== "finished") return null;
  for (const event of history.slice(-2).reverse()) {
    if (event.lastSeenAt !== cityAt && event.endedAt !== cityAt) continue;
    const participants = [event.sofiaId, ...event.participants.map(person => person.id)].sort();
    const { summary, intimate } = sceneFacts(scene, event.zoneId, participants);
    if (intimate) return { event, summary };
  }
  return null;
}

function completedSceneLesson(scene, intimate) {
  if (!intimate || scene.intimacy !== "finished" || typeof scene.sofia_lesson !== "string") return "";
  return scene.sofia_lesson.replace(/\s+/gu, " ").trim().slice(0, 240);
}

function rememberSceneLesson(event, lesson) {
  if (!lesson) return {};
  return { sofiaLessons: [...new Set([...(event?.sofiaLessons || []), lesson])] };
}

export function formatSofiaEncounterLessons(history, characterId) {
  if (!Array.isArray(history)) return "";
  const completed = history.filter(event => event.sofiaId === String(characterId) &&
    event.intimate === true && Array.isArray(event.sofiaLessons));
  const unique = [...new Set(completed.flatMap(event => event.sofiaLessons)
    .filter(lesson => typeof lesson === "string" && lesson.trim()))].slice(-6);
  if (!unique.length) return "";
  return "Личный опыт Софии из завершённых эпизодов. Применяй выводы, когда они уместны. Не считай, что эти правила подходят всем партнёрам.\n" +
    unique.map(lesson => "- " + lesson).join("\n");
}

function closeEncounter(event, scene, cityAt) {
  const participantIds = [event.sofiaId, ...event.participants.map(person => person.id)].sort();
  const { summary, intimate } = sceneFacts(scene, event.zoneId, participantIds);
  const details = event.details || [];
  const confirmedFinish = intimate && scene.intimacy === "finished";
  const lesson = completedSceneLesson(scene, intimate);
  const finalDetail = confirmedFinish && !details.includes(summary);
  return {
    ...event,
    endedAt: cityAt,
    observation: null,
    maxInvitation: null,
    ...rememberSceneLesson(event, lesson),
    details: finalDetail ? [...details, summary] : details,
    intimate: event.intimate === true || confirmedFinish,
  };
}

const OBSERVATION_LIFETIME_MS = 30 * 60_000;

function storedMaxInvitation(event) {
  return event.maxInvitation ?? (typeof event.observation?.invitation === "string"
    ? { text: event.observation.invitation, at: event.observation.at }
    : null);
}

export function canSofiaInviteAtNight(cityTime, maxLocationId) {
  const hour = cityTime.getUTCHours();
  return Boolean(getCityLocation(maxLocationId)) && (hour >= 22 || hour < 6);
}

function allowsHomeEncounter(zone, maxLocationId, homeWitnessEnabled, nightInvitations) {
  if (!isHomeEncounterZone(zone)) return true;
  if (maxLocationId === zone) return homeWitnessEnabled === true;
  return isMaxAtWork(maxLocationId) || nightInvitations;
}

export function advanceSofiaPrivateEncounters(previous, characters, updates, { recordedAt, cityAt, scene, maxLocationId, homeWitnessEnabled = false }) {
  let history = Array.isArray(previous) ? previous : [];
  const previousActive = history.at(-1);
  const nightInvitations = canSofiaInviteAtNight(new Date(cityAt), maxLocationId);
  if (previousActive?.endedAt === null &&
      !allowsHomeEncounter(previousActive.zoneId, maxLocationId, homeWitnessEnabled, nightInvitations)) {
    if (maxLocationId == null) return history;
    history = [...history.slice(0, -1), closeEncounter(previousActive, scene, cityAt)];
  }
  const actors = adultActors(characters);
  const sofias = [...actors].filter(([, person]) => nameKey(person) === "софия");
  if (sofias.length !== 1) return history;
  const [sofiaId] = sofias[0];
  const lastFinished = history.at(-1);
  if (lastFinished?.completedInRoom === true && lastFinished.sofiaId === sofiaId &&
      [sofiaId, ...lastFinished.participants.map(person => person.id)].some(id => Object.hasOwn(updates, id) &&
        privateEncounterZone(updates[id]?.private_zone_id) !== lastFinished.zoneId)) {
    const {completedInRoom, ...record} = lastFinished;
    history = [...history.slice(0, -1), record];
  }
  const active = history.at(-1)?.endedAt === null ? history.at(-1) : null;
  const participantLeft = active?.participants.some(person => Object.hasOwn(updates, person.id) &&
    privateEncounterZone(updates[person.id]?.private_zone_id) !== active.zoneId);
  if (!Object.hasOwn(updates, sofiaId)) {
    return participantLeft ? [...history.slice(0, -1), closeEncounter(active, scene, cityAt)] : history;
  }

  // A checkpoint can omit an actor. It cannot confirm that they left a room.
  const reportedZone = privateEncounterZone(updates[sofiaId]?.private_zone_id);
  const zone = allowsHomeEncounter(reportedZone, maxLocationId, homeWitnessEnabled, nightInvitations) ? reportedZone : "";
  if (zone && active?.zoneId === zone && active.participants.some(person =>
    actors.has(person.id) && !Object.hasOwn(updates, person.id))) {
    return participantLeft ? [...history.slice(0, -1), closeEncounter(active, scene, cityAt)] : history;
  }

  const others = [...actors].filter(([id]) => id !== sofiaId &&
    zone && privateEncounterZone(updates[id]?.private_zone_id) === zone)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, person]) => ({ id, name: String(person.name || "Персонаж").slice(0, 80) }));
  const participantIds = [sofiaId, ...others.map(person => person.id)].sort();
  const { summary, intimate } = sceneFacts(scene, zone, participantIds);
  const lesson = completedSceneLesson(scene, intimate);
  const observation = intimate && scene.intimacy === "ongoing" ? { text: summary, at: recordedAt } : null;
  const inMaxPresence = isHomeEncounterZone(zone) && maxLocationId === zone && homeWitnessEnabled;
  if (active && active.zoneId === zone && active.sofiaId === sofiaId &&
      active.participants.length === others.length && others.every((person, i) => person.id === active.participants[i].id)) {
    const details = active.details || [];
    const finished = intimate && scene.intimacy === "finished";
    const updatedDetails = summary && !details.includes(summary) && (details.length < 5 || (finished && details.length === 5)) ? [...details, summary] : details;
    return [...history.slice(0, -1), {
      ...active,
      ...(inMaxPresence && intimate ? { inMaxPresence: true } : {}),
      lastSeenAt: cityAt,
      ...(finished ? { endedAt: cityAt, completedInRoom: true } : {}),
      details: updatedDetails,
      ...rememberSceneLesson(active, lesson),
      intimate: active.intimate === true || intimate,
      observation,
      maxInvitation: finished ? null : storedMaxInvitation(active),
    }];
  }
  const closed = active ? [...history.slice(0, -1), closeEncounter(active, scene, cityAt)] : history;
  if (!zone || !others.length) return closed;
  const finished = intimate && scene.intimacy === "finished";
  const last = closed.at(-1);
  // A finished meeting remains one episode when the same people are still
  // together afterward. A new explicit ongoing scene can start a new one.
  const continuous = !active && last?.endedAt && last.completedInRoom === true &&
    last.sofiaId === sofiaId && last.zoneId === zone && last.participants.length === others.length &&
    others.every(({id}, i) => last.participants[i].id === id);
  if (continuous && (!observation || last.details?.includes(summary))) return closed;
  if (inMaxPresence && !observation && !finished) return closed;
  return [...closed, { zoneId: zone, ...(inMaxPresence ? { inMaxPresence } : {}), sofiaId, participants: others, details: summary ? [summary] : [], ...rememberSceneLesson(null, lesson), intimate, observation, recordedAt, startedAt: cityAt, lastSeenAt: cityAt, endedAt: finished ? cityAt : null, ...(finished ? {completedInRoom: true} : {}) }];
}

export function projectSofiaEncounterWitness(history, locationId, now = Date.now(), homeWitnessEnabled = false) {
  if (!Array.isArray(history) || !privateEncounterZone(locationId)) return null;
  const event = history.at(-1);
  if (event?.endedAt !== null || event.zoneId !== locationId || event.intimate !== true ||
      (event.inMaxPresence && !homeWitnessEnabled) ||
      typeof event.observation?.text !== "string") return null;
  const age = now - Date.parse(event.observation.sourceAt || event.observation.at);
  if (!Number.isFinite(age) || age < 0 || age > OBSERVATION_LIFETIME_MS) return null;
  return { locationId, text: event.observation.text };
}

function encounterId(event) {
  return createHash("sha256").update(JSON.stringify([
    event.sofiaId, event.zoneId, event.recordedAt || event.startedAt,
    event.participants.map(person => person.id).sort(),
  ])).digest("hex").slice(0, 32);
}

export function findSofiaEncounter(history, id) {
  return (Array.isArray(history) ? history : []).find(event =>
    privateEncounterZone(event.zoneId) && Array.isArray(event.participants) &&
    event.participants.length > 0 && encounterId(event) === id);
}

export function projectSofiaEncounterParticipation(history, locationId, now, homeWitnessEnabled) {
  if (isHomeEncounterZone(locationId) && homeWitnessEnabled !== true) return null;
  const witness = projectSofiaEncounterWitness(history, locationId, now, homeWitnessEnabled);
  if (!witness) return null;
  const event = history.at(-1);
  if (!Array.isArray(event.participants)) return null;
  const characterIds = [event.sofiaId, ...event.participants.map(person => person.id)];
  if (characterIds.length < 2 || characterIds.length > 10 || new Set(characterIds).size !== characterIds.length ||
      characterIds.some(id => typeof id !== "string" || !id)) return null;
  const invitation = storedMaxInvitation(event);
  const invitationAge = now - Date.parse(invitation?.at);
  return { ...witness, encounterId: encounterId(event), characterIds, observedAt: event.observation.at,
    ...(invitationAge >= 0 && invitationAge <= OBSERVATION_LIFETIME_MS ? { invitation: invitation.text } : {}) };
}

export function advanceObservedEncounter(history, entry, nextText, now = Date.now(), invitation = null) {
  const event = history?.at(-1);
  if (!event || event.endedAt !== null || encounterId(event) !== entry.encounterId ||
      event.observation?.at !== entry.observedAt) return null;
  const text = typeof nextText === "string" ? nextText.replace(/\s+/gu, " ").trim() : "";
  const previous = Array.isArray(event.details) ? event.details : [];
  const normalize = value => String(value).trim().toLocaleLowerCase("ru-RU").replaceAll("ё", "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (text.length < 20 || text.length > 720 ||
      [event.observation.text, ...previous].some(detail => normalize(detail) === normalize(text))) return null;
  const approvedIds = Array.isArray(invitation?.agreedIds) ? new Set(invitation.agreedIds) : new Set();
  const offer = !event.invitedMax && invitation?.speakerId === event.sofiaId &&
    approvedIds.size === entry.characterIds.length && entry.characterIds.every(id => approvedIds.has(id)) &&
    typeof invitation.text === "string" && invitation.text.trim().length >= 5 && invitation.text.trim().length <= 180
    ? invitation.text.replace(/\s+/gu, " ").trim() : "";
  return [...history.slice(0, -1), {
    ...event,
    ...(offer ? { invitedMax: true } : {}),
    details: [...previous, text, ...(offer ? ["София пригласила Макса: «" + offer + "»."] : [])],
    observation: { text, at: new Date(now).toISOString(), sourceAt: event.observation.sourceAt || entry.observedAt },
    maxInvitation: offer ? { text: offer, at: new Date(now).toISOString() } : storedMaxInvitation(event),
  }];
}

export function projectSofiaPrivateEncounters(history) {
  if (!Array.isArray(history)) return [];
  return history.slice(-20).reverse().filter(event =>
    privateEncounterZone(event.zoneId) && Array.isArray(event.participants) && event.participants.length > 0)
    .map(event => ({
      kind: "sofia_private_encounter",
      encounterId: encounterId(event),
      intimacyConfirmed: event.intimate === true,
      inMaxPresence: event.inMaxPresence === true,
      locationName: zoneName(event.zoneId),
      partnerCount: event.participants.length,
      partners:event.participants.map(p=>String(p?.name||"").replace(/[\r\n]+/g," ").trim().slice(0,80)).filter(Boolean).slice(0,6),
      startsAt: event.startedAt,
      endsAt: event.endedAt,
      lastSeenAt: event.lastSeenAt,
    }));
}

export function getSofiaPrivateEncounterMemories(history, characterId) {
  if (!Array.isArray(history)) return [];
  return history.filter(event => privateEncounterZone(event.zoneId) && Array.isArray(event.participants) &&
    [event.sofiaId, ...event.participants.map(person => person.id)].includes(String(characterId)))
    .map(event => ({
      description: "Личное воспоминание о встрече Софии в приватной зоне «" + zoneName(event.zoneId) +
        "»." + (event.intimate === true ? " По правилам мира это была измена." : "") +
        " Другие участники: " + event.participants.map(person => person.name).join(", ") +
        ". Игровое время начала: " + event.startedAt + (event.endedAt ? ". Встреча закончилась." : ". Последняя отметка: встреча ещё продолжалась.") +
        (event.inMaxPresence === true ? " Макс был в комнате в один из моментов встречи." : "") +
        (event.details?.length ? " Сохранённые подробности сцены: " + event.details.join(" ") : ""),
      occurred_at: event.recordedAt,
      importance: 5,
      known_by: [event.sofiaId, ...event.participants.map(person => person.id)],
      privateEncounter: true,
      canInitiateDisclosure: event.intimate === true && Boolean(event.endedAt) && event.sofiaId === String(characterId),
    }));
}

function matchSofiaEncounter(history, characterId, question) {
  if (typeof question !== "string" ||
      !/(?:\?|что было|что случилось|расскажи|помнишь|ты была|ты встречалась)/iu.test(question)) return null;
  const tokens = question.toLocaleLowerCase("ru-RU").replaceAll("ё", "е").match(/[а-я]+/gu) || [];
  const mentionsZone = name => {
    const words = String(name || "").toLocaleLowerCase("ru-RU").replaceAll("ё", "е").match(/[а-я]+/gu) || [];
    return words.some(word => {
      const stem = word.replace(/(?:ые|ие|[аяыеь])$/u, "");
      if (stem.length < 3) return false;
      const forms = new Set([word, ...["", "а", "я", "у", "ю", "е", "ы", "и", "ом", "ем", "ой", "ей",
        "ая", "ую", "ое", "ого", "ому", "ыми", "ых"].map(ending => stem + ending)]);
      return tokens.some(token => forms.has(token));
    });
  };
  const encounters = history.filter(event =>
    event.sofiaId === String(characterId) && privateEncounterZone(event.zoneId) &&
    Array.isArray(event.participants) && event.participants.length > 0);
  const participants = [...new Map(encounters.flatMap(event => event.participants)
    .map(person => [person.id, person])).values()];
  const { mentions } = resolveCharacterMentions(question, participants);
  const mentionedIds = new Set(mentions.map(person => person.id));
  const matching = encounters.filter(event =>
    event.participants.some(person => mentionedIds.has(String(person.id))) &&
    mentionsZone(getCityLocation(event.zoneId).name));
  const time = question.match(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/u)?.[0].padStart(5, "0");
  const dates = question.toLocaleLowerCase("ru-RU").match(/(?:^|\s)([0-3]?\d)\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+(\d{4}))?/u);
  const months = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const matchedByTime = matching.filter(event => {
    const started = Date.parse(event.startedAt);
    if (!time && !dates) return true;
    if (!Number.isFinite(started)) return false;
    const iso = new Date(started).toISOString();
    return (!time || iso.slice(11, 16) === time) &&
      (!dates || (Number(iso.slice(8, 10)) === Number(dates[1]) &&
        months[Number(iso.slice(5, 7)) - 1] === dates[2] &&
        (!dates[3] || iso.slice(0, 4) === dates[3])));
  });
  return matchedByTime.length === 1 ? matchedByTime[0] : null;
}

const spontaneousOpening = "Макс, я сама хочу тебе кое-что сказать. Я тебе изменила. ";

const naturalOpening = "Я тебе изменила. ";
const spokenPlaces = {
  caferestroom: "в туалете кафе",
  cafeprivateroom: "в отдельной комнате кафе",
  mallprivatelounge: "в отдельной гостиной торгового центра",
  restprivatehall: "в закрытом зале ресторана",
  gymshower: "в душевой фитнес-клуба",
  gymchanging: "в раздевалке фитнес-клуба",
  homebedroom: "в спальне дома",
  homebathroom: "в ванной дома",
  homehall: "в прихожей",
  homeliving: "в гостиной",
  homekitchen: "на кухне",
  homebalcony: "на балконе дома",
  clubrestroom: "в туалете ночного клуба",
  clubstallone: "в первой кабинке туалета ночного клуба",
  clubstalltwo: "во второй кабинке туалета ночного клуба",
  clubstallthree: "в третьей кабинке туалета ночного клуба",
  parkrestroom: "в туалете парка",
  officemeeting: "в переговорной в офисе",
  officerestroom: "в туалете в офисе",
  mallrestroom: "в туалете торгового центра",
  gymrestroom: "в туалете фитнес-клуба",
  restroom: "в туалете ресторана",
  waterrestroom: "в туалете на набережной",
};

function spokenEncounterLocation(event) {
  return spokenPlaces[event.zoneId] || "в месте, которое на карте называется «" + zoneName(event.zoneId) + "»";
}

function spontaneousEncounterLine(event, characterId, legacy = false) {
  if (event?.sofiaId !== String(characterId) || !event.endedAt || event.intimate !== true ||
      !privateEncounterZone(event.zoneId) || !event.participants?.length) return null;
  const started = Date.parse(event.startedAt);
  if (!Number.isFinite(started)) return null;
  const time = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "UTC", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
  }).format(started);
  if (!legacy) {
    const names = event.participants.map(person => person.name).join(", ");
    return naturalOpening + "Это было " + spokenEncounterLocation(event) +
      ". Там были я и " + names + ". Это было " + time + ".";
  }
  return spontaneousOpening + "Место — «" +
    zoneName(event.zoneId) + "». Со мной " +
    (event.participants.length === 1 ? "был один человек — " : "были ") +
    event.participants.map(person => person.name).join(", ") + ". Это было " + time + ".";
}

export function sofiaPhoneOpenings(history, characterId, selectedId = null) {
  if (!Array.isArray(history)) return [];
  if (selectedId) {
    const event = findSofiaEncounter(history, selectedId);
    if (event?.sofiaId !== String(characterId)) return [];
    return [{ encounterId: selectedId, text: "Да, я помню. Мы встретились " + spokenEncounterLocation(event) + ". Там были я и " +
      event.participants.map(person => person.name).join(", ") + "." }];
  }
  return history.slice().reverse().flatMap(event => {
    const text = spontaneousEncounterLine(event, characterId);
    return text ? [{ encounterId: encounterId(event), text, legacyText: spontaneousEncounterLine(event, characterId, true) }] : [];
  });
}

export function spontaneousSofiaPhoneReply(history, characterId) {
  return sofiaPhoneOpenings(history, characterId)[0]?.text || null;
}

function encounterFollowUpKind(question) {
  if (typeof question !== "string") return null;
  const text = question.trim().toLocaleLowerCase("ru-RU").replaceAll("ё", "е")
    .replace(/[?!.…\s]+$/u, "").replace(/^(?:(?:а|и|ну)\s+)*/u, "");
  if (/^(?:ты )?видела (?:его|ее) (?:голым|голой|обнаженным|обнаженной|без одежды)$/u.test(text)) return "nudity";
  if (/^что (?:ты имеешь в виду|значит) «?(?:дурачились|поиграли|помылись)»?$/u.test(text)) return "clarification";
  if (/^(?:что (?:вы|ты) (?:там |тогда )?(?:делали|делала|сделали|сделала)|что (?:там |тогда )?(?:было|произошло) дальше|расскажи (?:об этом |про это )?подробнее|что дальше|расскажи|подробнее)(?:\s+(?:вдвоем|вместе|потом|там|тогда))*$/u.test(text)) return "details";
  return null;
}

export function confirmedSofiaPhoneReply(history, characterId, question, previousTurns = [], selectedId = null) {
  if (!Array.isArray(history)) return null;
  const followUp = encounterFollowUpKind(question);
  let event = matchSofiaEncounter(history, characterId, question);
  if (!event && followUp) {
    for (const turn of previousTurns.slice(-12).reverse()) {
      if (turn.speaker_type === "character" &&
          (turn.content?.startsWith(spontaneousOpening) || turn.content?.startsWith(naturalOpening))) {
        const matches = history.filter(candidate =>
          spontaneousEncounterLine(candidate, characterId) === turn.content ||
          spontaneousEncounterLine(candidate, characterId, true) === turn.content);
        event = matches.length === 1 ? matches[0] : null;
        if (event) break;
      }
      if (turn.speaker_type !== "user") continue;
      event = matchSofiaEncounter(history, characterId, turn.content);
      if (event || !encounterFollowUpKind(turn.content)) break;
    }
  }
  if (!event && followUp && selectedId) {
    const selected = findSofiaEncounter(history, selectedId);
    if (selected?.sofiaId === String(characterId)) event = selected;
  }
  if (!event) return null;
  if (followUp === "nudity") return "Я не могу сказать наверняка. Помню только, что мы остались наедине.";
  if (followUp) {
    const details = Array.isArray(event.details) ? event.details.filter(detail => typeof detail === "string") : [];
    if (!details.length) return "Я помню, с кем и где была. А вот что именно мы делали, сейчас не вспомню.";
    const scene = details.join(" ").replace(/София и [^.!?]+? остались вдво[её]м/iu, "мы остались вдвоём")
      .replace(/скрыли встречу от Макса/giu, "не сказали тебе об этой встрече");
    if (previousTurns.slice(-6).some(turn => turn.speaker_type === "character" && turn.content?.includes(scene))) {
      return "Это всё, что я помню об этой встрече.";
    }
    return followUp === "clarification" ? "Я имела в виду вот что. " + scene : scene;
  }
  const names = event.participants.map(person => person.name).join(", ");
  return "Да, я тебе изменила. Это было " + spokenEncounterLocation(event) +
    ". Там были я и " + names + ".";
}
