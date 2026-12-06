import { CITY_LOCATIONS, getCityLocation } from "./city-navigation.js";

export const PRIVATE_ENCOUNTER_ZONES = Object.freeze(CITY_LOCATIONS.filter(place => (place.private && place.id !== "home") || place.id === "clubrestroom"));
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

function adultActors(characters) {
  return new Map(characters.filter(person => {
    const age = String(person.age ?? "").trim();
    return person.id && /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 120 && nameKey(person) !== "макс";
  }).map(person => [String(person.id), person]));
}

export function advanceSofiaPrivateEncounters(previous, characters, updates, { recordedAt, cityAt, scene, maxLocationId }) {
  let history = Array.isArray(previous) ? previous : [];
  const previousActive = history.at(-1);
  const maxAtWork = isMaxAtWork(maxLocationId);
  if (previousActive?.endedAt === null && isHomeEncounterZone(previousActive.zoneId) && !maxAtWork) {
    if (maxLocationId == null) return history;
    history = [...history.slice(0, -1), { ...previousActive, endedAt: cityAt }];
  }
  const actors = adultActors(characters);
  const sofias = [...actors].filter(([, person]) => nameKey(person) === "софия");
  if (sofias.length !== 1) return history;
  const [sofiaId] = sofias[0];
  const active = history.at(-1)?.endedAt === null ? history.at(-1) : null;
  if (!Object.hasOwn(updates, sofiaId)) {
    const departure = active?.participants.some(person => Object.hasOwn(updates, person.id) &&
      privateEncounterZone(updates[person.id]?.private_zone_id) !== active.zoneId);
    return departure ? [...history.slice(0, -1), { ...active, endedAt: cityAt }] : history;
  }

  // A checkpoint can omit an actor. It cannot confirm that they left a room.
  const reportedZone = privateEncounterZone(updates[sofiaId]?.private_zone_id);
  const zone = isHomeEncounterZone(reportedZone) && !maxAtWork ? "" : reportedZone;
  if (zone && active?.zoneId === zone && active.participants.some(person =>
    actors.has(person.id) && !Object.hasOwn(updates, person.id))) return history;

  const others = [...actors].filter(([id]) => id !== sofiaId &&
    zone && privateEncounterZone(updates[id]?.private_zone_id) === zone)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, person]) => ({ id, name: String(person.name || "Персонаж").slice(0, 80) }));
  const participantIds = [sofiaId, ...others.map(person => person.id)].sort();
  const sceneIds = Array.isArray(scene?.participant_ids) && scene.participant_ids.length === participantIds.length
    ? scene.participant_ids.map(String).sort() : [];
  const summary = scene?.zone_id === zone && participantIds.every((id, i) => id === sceneIds[i]) &&
    typeof scene.summary === "string" ? scene.summary.replace(/\s+/g, " ").trim().slice(0, 360) : "";
  if (active && active.zoneId === zone && active.sofiaId === sofiaId &&
      active.participants.length === others.length && others.every((person, i) => person.id === active.participants[i].id)) {
    const details = active.details || [];
    const updatedDetails = summary && !details.includes(summary) && details.length < 5 ? [...details, summary] : details;
    return [...history.slice(0, -1), { ...active, lastSeenAt: cityAt, details: updatedDetails }];
  }
  const closed = active ? [...history.slice(0, -1), { ...active, endedAt: cityAt }] : history;
  if (!zone || !others.length) return closed;
  return [...closed, { zoneId: zone, sofiaId, participants: others, details: summary ? [summary] : [], recordedAt, startedAt: cityAt, lastSeenAt: cityAt, endedAt: null }];
}

export function projectSofiaPrivateEncounters(history) {
  if (!Array.isArray(history)) return [];
  return history.slice(-20).reverse().filter(event =>
    privateEncounterZone(event.zoneId) && Array.isArray(event.participants) && event.participants.length > 0)
    .map(event => ({
      kind: "sofia_private_encounter",
      locationName: zoneName(event.zoneId),
      partnerCount: event.participants.length,
      startsAt: event.startedAt,
      endsAt: event.endedAt,
      lastSeenAt: event.lastSeenAt,
    }));
}

export function getSofiaPrivateEncounterMemories(history, characterId) {
  if (!Array.isArray(history)) return [];
  return history.filter(event => privateEncounterZone(event.zoneId) && Array.isArray(event.participants) &&
    [event.sofiaId, ...event.participants.map(person => person.id)].includes(String(characterId)))
    .slice(-12)
    .map(event => ({
      description: "Личное воспоминание о встрече Софии в приватной зоне «" + zoneName(event.zoneId) +
        "». По правилам мира это была измена. Другие участники: " + event.participants.map(person => person.name).join(", ") +
        ". Игровое время начала: " + event.startedAt + (event.endedAt ? ". Встреча закончилась." : ". Последняя отметка: встреча ещё продолжалась.") +
        (event.details?.length ? " Сохранённые подробности сцены: " + event.details.join(" ") : ""),
      occurred_at: event.recordedAt,
      importance: 5,
      known_by: [event.sofiaId, ...event.participants.map(person => person.id)],
      privateEncounter: true,
    }));
}

function matchSofiaEncounter(history, characterId, question) {
  if (typeof question !== "string" ||
      !/(?:\?|что было|что случилось|расскажи|помнишь|ты была|ты встречалась)/iu.test(question)) return null;
  const tokens = question.toLocaleLowerCase("ru-RU").replaceAll("ё", "е").match(/[а-я]+/gu) || [];
  const mentions = name => {
    const words = String(name || "").toLocaleLowerCase("ru-RU").replaceAll("ё", "е").match(/[а-я]+/gu) || [];
    return words.some(word => {
      const stem = word.replace(/(?:ые|ие|[аяыеь])$/u, "");
      if (stem.length < 3) return false;
      const forms = new Set([word, ...["", "а", "я", "у", "ю", "е", "ы", "и", "ом", "ем", "ой", "ей",
        "ая", "ую", "ое", "ого", "ому", "ыми", "ых"].map(ending => stem + ending)]);
      return tokens.some(token => forms.has(token));
    });
  };
  const matching = history.filter(event =>
    event.sofiaId === String(characterId) && privateEncounterZone(event.zoneId) &&
    Array.isArray(event.participants) && event.participants.length > 0 &&
    event.participants.some(person => mentions(person.name)) &&
    mentions(getCityLocation(event.zoneId).name));
  return matching.length === 1 ? matching[0] : null;
}

function isEncounterFollowUp(question) {
  return typeof question === "string" && /^(?:(?:а|и|ну)\s+)*(?:что (?:вы|ты) (?:там |тогда )?(?:делали|делала|сделали|сделала)|что (?:там |тогда )?(?:было|произошло) дальше|расскажи (?:об этом |про это )?подробнее|(?:и )?что дальше|а подробнее)(?:\s+(?:вдвоём|вдвоем|вместе|потом|там|тогда))*[?!.…\s]*$/iu.test(question.trim());
}

export function confirmedSofiaPhoneReply(history, characterId, question, previousTurns = []) {
  if (!Array.isArray(history)) return null;
  let event = matchSofiaEncounter(history, characterId, question);
  if (!event && isEncounterFollowUp(question)) {
    for (const turn of previousTurns.slice(-12).reverse()) {
      if (turn.speaker_type !== "user") continue;
      event = matchSofiaEncounter(history, characterId, turn.content);
      if (event || !isEncounterFollowUp(turn.content)) break;
    }
  }
  if (!event) return null;
  if (isEncounterFollowUp(question)) {
    const details = Array.isArray(event.details) ? event.details.filter(detail => typeof detail === "string") : [];
    if (!details.length) return "Да, это была измена. Я помню, с кем и где была. Других подробностей сейчас не могу вспомнить.";
    const scene = details.join(" ").replace(/София и [^.!?]+? остались вдво[её]м/iu, "мы остались вдвоём")
      .replace(/скрыли встречу от Макса/giu, "не сказали тебе об этой встрече");
    return "Да, это была измена. " + scene;
  }
  const names = event.participants.map(person => person.name).join(", ");
  return "Макс, да, я тебе изменила. Мы были в приватной зоне «" + zoneName(event.zoneId) +
    "». Со мной " + (event.participants.length === 1 ? "был один человек — " : "были ") + names + ".";
}
