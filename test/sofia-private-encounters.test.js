import test from "node:test";
import assert from "node:assert/strict";
import { rankCharacterKnownWorldEvents } from "../src/world-life.js";
import { advanceObservedEncounter, advanceSofiaPrivateEncounters, confirmedSofiaPhoneReply, sofiaPhoneOpenings, formatSofiaEncounterLessons, getSofiaPrivateEncounterMemories, privateEncounterZone, projectSofiaEncounterWitness, projectSofiaEncounterParticipation, projectSofiaPrivateEncounters, recentEncounterVariety } from "../src/sofia-private-encounters.js";

const characters = [
  { id: "s", name: "София", age: 30 }, { id: "r", name: "Роман", age: 32 },
  { id: "v", name: "Виктория", age: 29 }, { id: "m", name: "Макс", age: 31 },
  { id: "u", name: "Неизвестный", age: null },
];
const privateRoom = { private_zone_id: "clubstallone" };
const elsewhere = { public_location_id: "clubdance" };
const checkpoint = n => new Date(Date.UTC(2026, 11, 6, 22, n)).toISOString();
const advance = (previous, updates, n, scene) => advanceSofiaPrivateEncounters(previous, characters, updates,
  { recordedAt: checkpoint(n), cityAt: checkpoint(n), scene });

test("records a single scene while the full adult group remains and isolates memories", () => {
  const attendees = { s: privateRoom, r: privateRoom, v: privateRoom, m: privateRoom, u: privateRoom };
  const scene = { zone_id: "clubstallone", participant_ids: ["r", "v", "s"], summary: "Они согласились остаться наедине." };
  let history = advance([], attendees, 1, scene);
  assert.deepEqual(history[0].participants.map(person => person.id), ["r", "v"]);
  history = advance(history, attendees, 2, scene);
  assert.equal(history.length, 1);
  assert.equal(history[0].startedAt, checkpoint(1));
  assert.equal(history[0].lastSeenAt, checkpoint(2));
  assert.equal(history[0].details.length, 1);
  assert.match(getSofiaPrivateEncounterMemories(history, "s")[0].description, /остаться наедине/);
  assert.doesNotMatch(getSofiaPrivateEncounterMemories(history, "s")[0].description, /измен/);
  assert.equal(getSofiaPrivateEncounterMemories(history, "r").length, 1);
  assert.equal(getSofiaPrivateEncounterMemories(history, "m").length, 0);
  assert.equal(getSofiaPrivateEncounterMemories(history, "u").length, 0);

  history = advance(history, { s: privateRoom, r: privateRoom }, 3);
  assert.equal(history[0].endedAt, null);
  history = advance(history, { s: privateRoom, r: privateRoom, v: elsewhere }, 4, scene);
  assert.equal(history[0].endedAt, checkpoint(4));
  assert.deepEqual(history[1].details, []);
  assert.equal(projectSofiaPrivateEncounters(history)[0].partnerCount, 1);
  assert.equal(projectSofiaPrivateEncounters(history)[0].endsAt, null);
  assert.match(projectSofiaPrivateEncounters(history)[0].locationName, /ночной клуб · кабинка 1/i);
  assert.equal(advance(history, { r: elsewhere }, 5).at(-1).endedAt, checkpoint(5));
});

test("public coincidence, separate rooms and Sofia alone never start a private encounter", () => {
  assert.deepEqual(advance([], { s: elsewhere, r: elsewhere }, 1), []);
  assert.deepEqual(advance([], { s: privateRoom, r: { private_zone_id: "clubstalltwo" } }, 1), []);
  assert.deepEqual(advance([], { s: privateRoom, m: privateRoom }, 1), []);
});

test("toilets and showers are encounter zones; daytime home scenes require Max to be at work", () => {
  for (const zone of ["parkrestroom", "caferestroom", "officerestroom", "mallrestroom", "gymrestroom",
    "gymshower", "restroom", "waterrestroom", "clubrestroom", "clubstallone", "homebathroom", "homebedroom"]) {
    assert.equal(privateEncounterZone(zone), zone);
  }
  const updates = { s: { private_zone_id: "homebedroom" }, r: { private_zone_id: "homebedroom" } };
  const at = (history, maxLocationId, minute) => advanceSofiaPrivateEncounters(history, characters, updates, {
    recordedAt: checkpoint(minute), cityAt: checkpoint(minute).replace("T22:", "T14:"), maxLocationId,
  });
  assert.deepEqual(at([], null, 1), []);
  assert.deepEqual(at([], "home", 1), []);
  assert.deepEqual(at([], "center", 1), []);
  const history = at([], "officework", 2);
  assert.equal(history[0].zoneId, "homebedroom");
  assert.equal(at(history, null, 3)[0].endedAt, null);
  const closed = at(history, "homehall", 4);
  assert.equal(closed.length, 1);
  assert.equal(closed[0].endedAt, checkpoint(4).replace("T22:", "T14:"));
});

test("only a fresh ongoing confirmed scene in Max's exact room is visible", () => {
  const attendees = { s: privateRoom, r: privateRoom };
  const scene = { zone_id: "clubstallone", participant_ids: ["r", "s"], consent: true,
    intimacy: "ongoing", summary: "Подтверждённое наблюдение в комнате." };
  const history = advance([], attendees, 1, scene);
  const witness = (events, location, now = checkpoint(1)) =>
    projectSofiaEncounterWitness(events, location, Date.parse(now));
  assert.equal(witness(history, "clubstallone")?.text, scene.summary);
  assert.equal(witness(history, "clubrestroom"), null);
  assert.equal(witness(history, "clubstallone", checkpoint(35)), null);
  assert.equal(witness(advance([], attendees, 1, { ...scene, consent: false }), "clubstallone"), null);
  assert.equal(witness(advance([], attendees, 1, { ...scene, participant_ids: ["r", "s", "v"] }), "clubstallone"), null);
  const finished = advance(history, attendees, 2, { ...scene, intimacy: "finished" });
  assert.equal(witness(finished, "clubstallone", checkpoint(2)), null);
  const left = advance(finished, { s: elsewhere, r: elsewhere }, 3);
  assert.equal(getSofiaPrivateEncounterMemories(left, "s")[0].canInitiateDisclosure, true);
  assert.equal(getSofiaPrivateEncounterMemories(left, "r")[0].canInitiateDisclosure, false);
  assert.equal(getSofiaPrivateEncounterMemories(left, "m").length, 0);
});

test("the departing group's final detail is remembered even after five prior details", () => {
  const attendees = { s: privateRoom, r: privateRoom };
  const scene = { zone_id: "clubstallone", participant_ids: ["r", "s"], consent: true, intimacy: "ongoing" };
  let history = [];
  for (let minute = 1; minute <= 5; minute++) {
    history = advance(history, attendees, minute, { ...scene, summary: "Деталь " + minute });
  }
  const finished = { ...scene, intimacy: "finished", summary: "Прощание у двери." };
  const newGroup = { s: privateRoom, r: elsewhere, v: privateRoom };
  const closed = advance(history, newGroup, 6, finished);
  assert.equal(closed[0].endedAt, checkpoint(6));
  assert.equal(closed[0].observation, null);
  assert.deepEqual(closed[0].details, [...history[0].details, finished.summary]);
  assert.match(getSofiaPrivateEncounterMemories(closed, "r")[0].description, /Прощание у двери/);
  assert.deepEqual(closed[1].details, []);
  assert.doesNotMatch(getSofiaPrivateEncounterMemories(closed, "v")[0].description, /Прощание у двери/);
  const mismatch = advance(history, { s: elsewhere, r: elsewhere }, 6, { ...finished, participant_ids: ["s", "v"] });
  assert.deepEqual(mismatch[0].details, history[0].details);
});

test("phone recall recognizes instrumental forms of a participant's name", () => {
  const room = { private_zone_id: "gymshower" };
  const history = advanceSofiaPrivateEncounters([], [...characters, { id: "d", name: "Дмитрий", age: 30 }],
    { s: room, d: room }, { recordedAt: checkpoint(1), cityAt: checkpoint(1) });
  const question = "София, что было между тобой и Дмитрием в душевой?";
  assert.match(confirmedSofiaPhoneReply(history, "s", question), /Дмитрий/);
  assert.equal(confirmedSofiaPhoneReply(history, "s", question.replace("Дмитрием", "Романом")), null);
  assert.equal(confirmedSofiaPhoneReply(history, "m", question), null);
});

test("a specific encounter remains addressable after another meeting in the same room", () => {
  const event = {
    sofiaId: "s", zoneId: "gymshower", participants: [{ id: "r", name: "Роман" }],
    startedAt: "2026-12-06T09:00:00Z", endedAt: "2026-12-06T09:10:00Z", intimate: true,
    details: ["Заговорили о тренировке."],
  };
  const next = {
    ...event, startedAt: "2026-12-06T11:00:00Z", endedAt: "2026-12-06T11:10:00Z",
    details: ["Обсудили следующую прогулку."],
  };
  const id = projectSofiaPrivateEncounters([event])[0].encounterId;
  assert.equal(projectSofiaPrivateEncounters([event, next])[1].encounterId, id);
  const question = "Что было между тобой и Романом в душевой 6 декабря в 11:00?";
  assert.match(confirmedSofiaPhoneReply([event, next], "s", question), /Роман/);
  assert.match(confirmedSofiaPhoneReply([event, next], "s", "Расскажи", [{speaker_type:"user", content:question}]), /следующую прогулку/);
  assert.match(confirmedSofiaPhoneReply([event, next], "s", "Расскажи", [], id), /о тренировке/);
  assert.equal(confirmedSofiaPhoneReply([event, next], "r", "Расскажи", [], id), null);
  assert.equal(confirmedSofiaPhoneReply([event, next], "s", question.replace("6 декабря", "7 декабря")), null);
});

test("completion at the detail limit is retained even before the participants leave", () => {
  const attendees = { s: privateRoom, r: privateRoom };
  const scene = { zone_id: "clubstallone", participant_ids: ["s", "r"], consent: true, intimacy: "ongoing" };
  let history = [];
  for (let minute = 1; minute <= 5; minute++) {
    history = advance(history, attendees, minute, { ...scene, summary: "Деталь " + minute });
  }
  history = advance(history, attendees, 6, { ...scene, intimacy: "finished", summary: "Прощание у двери." });
  history = advance(history, { s: elsewhere, r: elsewhere }, 7);
  assert.equal(history[0].details.at(-1), "Прощание у двери.");
  assert.equal(history[0].details.length, 6);
});

test("the optional home witness mode needs the exact room and a confirmed ongoing scene", () => {
  const room = "homebedroom";
  const updates = { s: { private_zone_id: room }, r: { private_zone_id: room } };
  const scene = { zone_id: room, participant_ids: ["s", "r"], consent: true, intimacy: "ongoing",
    summary: "София и Роман обменялись поцелуем." };
  const daytime = minute => checkpoint(minute).replace("T22:", "T14:");
  const at = (previous, maxLocationId, homeWitnessEnabled, currentScene = scene, minute = 1) =>
    advanceSofiaPrivateEncounters(previous, characters, updates, {
      recordedAt: daytime(minute), cityAt: daytime(minute), maxLocationId, homeWitnessEnabled, scene: currentScene,
    });
  assert.deepEqual(at([], room, false), []);
  assert.deepEqual(at([], "home", true), []);
  assert.deepEqual(at([], "homehall", true), []);
  assert.deepEqual(at([], room, true, { ...scene, consent: false }), []);
  assert.deepEqual(at([], room, true, { ...scene, participant_ids: ["s", "r", "m"] }), []);

  const events = at([], room, true);
  assert.equal(events[0].inMaxPresence, true);
  assert.equal(projectSofiaPrivateEncounters(events)[0].inMaxPresence, true);
  assert.equal(projectSofiaEncounterWitness(events, room, Date.parse(daytime(1)), true)?.text, scene.summary);
  assert.equal(projectSofiaEncounterWitness(events, room, Date.parse(daytime(1)), false), null);
  assert.equal(projectSofiaEncounterWitness(events, "homehall", Date.parse(daytime(1)), true), null);

  const departed = at(events, "homehall", true, scene, 2);
  assert.equal(departed[0].endedAt, daytime(2));
  assert.equal(projectSofiaEncounterWitness(departed, room, Date.parse(daytime(2)), true), null);
  assert.equal(at([], "office", false)[0].inMaxPresence, undefined);
});

test("Sofia's lessons require a confirmed ending and remain private across checkpoints", () => {
  const attendees = { s: privateRoom, r: privateRoom };
  const scene = { zone_id: "clubstallone", participant_ids: ["r", "s"], consent: true,
    intimacy: "ongoing", summary: "Они поговорили о границах.",
    sofia_lesson: "С Романом мне легче прямо говорить о границах." };
  let history = advance([], attendees, 1, scene);
  assert.equal(formatSofiaEncounterLessons(history, "s"), "");
  history = advance(history, attendees, 2, { ...scene, intimacy: "finished", consent: false });
  assert.equal(formatSofiaEncounterLessons(history, "s"), "");
  history = advance(history, attendees, 3, { ...scene, intimacy: "finished" });
  history = advance(history, attendees, 4, { ...scene, intimacy: "finished" });
  const departed = advance(history, { s: elsewhere, r: elsewhere }, 5);
  assert.deepEqual(departed[0].sofiaLessons, [scene.sofia_lesson]);
  assert.match(formatSofiaEncounterLessons(departed, "s"), /говорить о границах/);
  assert.equal(formatSofiaEncounterLessons(departed, "r"), "");
  assert.equal(projectSofiaPrivateEncounters(departed)[0].sofiaLessons, undefined);
});

test("Sofia says where the café encounter happened in a natural sentence", () => {
  const startedAt = checkpoint(1);
  const event = {
    zoneId: "caferestroom", sofiaId: "s", participants: [{ id: "r", name: "Роман" }],
    startedAt, endedAt: checkpoint(2), intimate: true, details: ["Мы остались вдвоём."],
  };
  const [opening] = sofiaPhoneOpenings([event], "s");
  assert.match(opening.text, /Это было в туалете кафе\. Там были я и Роман\./);
  assert.match(opening.legacyText, /Кафе · Туалет/);
  assert.match(confirmedSofiaPhoneReply([event], "s", "Расскажи", [
    { speaker_type: "character", content: opening.legacyText },
  ]), /остались вдвоём/);
});

test("a private restaurant hall keeps all three adults with Sofia in one encounter", () => {
  const room = { private_zone_id: "restprivatehall" };
  const roster = [...characters, { id: "d", name: "Дмитрий", age: 30 }];
  const attendees = { s: room, r: room, v: room, d: room, u: room };
  const scene = {
    zone_id: "restprivatehall", participant_ids: ["r", "v", "d", "s"], consent: true,
    intimacy: "ongoing", summary: "Они согласились провести вечер вместе.",
  };
  const history = advanceSofiaPrivateEncounters([], roster, attendees, {
    recordedAt: checkpoint(1), cityAt: checkpoint(1), scene,
  });
  assert.equal(history.length, 1);
  assert.deepEqual(history[0].participants.map(person => person.id), ["d", "r", "v"]);
  const [entry] = projectSofiaPrivateEncounters(history);
  assert.equal(entry.partnerCount, 3);
  assert.match(entry.locationName, /Ресторан.*Закрытый зал/);
  assert.equal(entry.intimacyConfirmed, true);
  assert.deepEqual(getSofiaPrivateEncounterMemories(history, "d")[0].known_by, ["s", "d", "r", "v"]);
  assert.deepEqual(getSofiaPrivateEncounterMemories(history, "u"), []);

  const wrongCast = advanceSofiaPrivateEncounters([], roster, attendees, {
    recordedAt: checkpoint(1), cityAt: checkpoint(1),
    scene: { ...scene, participant_ids: ["s", "r"] },
  });
  assert.equal(projectSofiaPrivateEncounters(wrongCast)[0].intimacyConfirmed, false);
  assert.deepEqual(recentEncounterVariety(history), []);
  const closed = advanceSofiaPrivateEncounters(history, roster, { s: elsewhere }, {
    recordedAt: checkpoint(2), cityAt: checkpoint(2),
  });
  assert.deepEqual(recentEncounterVariety(closed), [{
    zone_id: "restprivatehall", building_id: "restaurant", other_participants: 3,
  }]);
});

test("Sofia can host a mixed group at night while Max is elsewhere in the house", () => {
  const room = "homeliving";
  const position = { private_zone_id: room };
  const updates = { s: position, r: position, v: position };
  const scene = { zone_id: room, participant_ids: ["s", "r", "v"], consent: true,
    intimacy: "ongoing", summary: "София, Роман и Виктория остались вместе в гостиной." };
  const run = (cityAt, maxLocationId, homeWitnessEnabled = false) => advanceSofiaPrivateEncounters([], characters, updates, {
    recordedAt: checkpoint(1), cityAt, maxLocationId, homeWitnessEnabled, scene,
  });
  const night = checkpoint(1);
  assert.deepEqual(run(night, null), []);
  assert.deepEqual(run(night, room), []);
  assert.deepEqual(run("2026-12-07T06:00:00Z", "homekitchen"), []);
  const [event] = run(night, "homekitchen");
  assert.deepEqual(event.participants.map(person => person.name), ["Роман", "Виктория"]);
  assert.equal(event.intimate, true);
  assert.equal(event.inMaxPresence, undefined);
  assert.equal(run("2026-12-07T05:59:59Z", "center").length, 1);
  assert.equal(run(night, room, true)[0].inMaxPresence, true);
});

test("Max entering and leaving the room keeps the same encounter and its participants' memory", () => {
  const room = "homeliving";
  const position = { private_zone_id: room };
  const updates = { s: position, r: position, v: position };
  const scene = { zone_id: room, participant_ids: ["s", "r", "v"], consent: true,
    intimacy: "ongoing", summary: "Они продолжают разговор в гостиной." };
  const at = (previous, minute, maxLocationId) => advanceSofiaPrivateEncounters(previous, characters, updates, {
    recordedAt: checkpoint(minute), cityAt: checkpoint(minute), maxLocationId, homeWitnessEnabled: true, scene,
  });
  const start = at([], 1, "homekitchen");
  const [original] = projectSofiaPrivateEncounters(start);
  const witnessed = at(start, 2, room);
  const left = at(witnessed, 3, "homekitchen");
  assert.equal(left.length, 1);
  assert.equal(left[0].endedAt, null);
  assert.equal(projectSofiaPrivateEncounters(left)[0].encounterId, original.encounterId);
  assert.equal(projectSofiaEncounterParticipation(left, "homekitchen", Date.parse(checkpoint(3)), true), null);
  for (const id of ["s", "r", "v"]) {
    assert.match(getSofiaPrivateEncounterMemories(left, id)[0].description, /Макс был в комнате/);
  }
  assert.deepEqual(getSofiaPrivateEncounterMemories(left, "u"), []);
});

test("relevant older personal encounters reach the context ranker", () => {
  const events = Array.from({ length: 20 }, (_, i) => ({
    zoneId: "clubstallone", sofiaId: "s", participants: [{ id: "r", name: "Роман" }],
    recordedAt: checkpoint(i), startedAt: checkpoint(i), endedAt: checkpoint(i + 1),
    details: [i === 0 ? "Они обсудили телескоп и созвездия." : "Они поговорили о музыке."],
  }));
  const memories = getSofiaPrivateEncounterMemories(events, "r");
  const [best] = rankCharacterKnownWorldEvents(memories, "r", "телескоп", 1);
  assert.match(best.description, /телескоп/);
});

test("the player can join only a fresh visible encounter and receives its exact cast", () => {
  const attendees = { s: privateRoom, r: privateRoom, v: privateRoom };
  const scene = { zone_id: "clubstallone", participant_ids: ["r", "v", "s"], consent: true,
    intimacy: "ongoing", summary: "Они продолжают разговор." };
  const history = advance([], attendees, 1, scene);
  const now = Date.parse(checkpoint(1));
  assert.deepEqual(projectSofiaEncounterParticipation(history, "clubstallone", now), {
    locationId: "clubstallone", text: scene.summary,
    encounterId: projectSofiaPrivateEncounters(history)[0].encounterId,
    characterIds: ["s", "r", "v"], observedAt: checkpoint(1),
  });
  assert.equal(projectSofiaEncounterParticipation(history, "clubrestroom", now), null);
  assert.equal(projectSofiaEncounterParticipation(history, "clubstallone", now + 31 * 60_000), null);
  const closed = advance(history, { s: elsewhere, r: elsewhere, v: elsewhere }, 2);
  assert.equal(projectSofiaEncounterParticipation(closed, "clubstallone", Date.parse(checkpoint(2))), null);
});

test("refresh adds a new observation to the same scene without extending its source lifetime", () => {
  const attendees = { s: privateRoom, r: privateRoom };
  const scene = { zone_id: "clubstallone", participant_ids: ["r", "s"], consent: true,
    intimacy: "ongoing", summary: "Они ненадолго замолчали." };
  const original = advance([], attendees, 1, scene);
  const moment = Date.parse(checkpoint(1));
  const entry = projectSofiaEncounterParticipation(original, "clubstallone", moment);
  const text = "София первой нарушила молчание и тихо спросила Романа, всё ли в порядке.";
  const next = advanceObservedEncounter(original, entry, text, moment + 15_000);
  assert.deepEqual(next[0].details, [scene.summary, text]);
  assert.equal(next[0].observation.sourceAt, checkpoint(1));
  assert.equal(projectSofiaEncounterParticipation(next, "clubstallone", moment + 15_000).encounterId, entry.encounterId);
  assert.equal(advanceObservedEncounter(next, entry, "Этот запоздавший фрагмент не должен сохраниться.", moment + 20_000), null);
  assert.equal(advanceObservedEncounter(original, entry, scene.summary.toUpperCase(), moment + 1_000), null);
  assert.equal(projectSofiaEncounterParticipation(next, "clubstallone", moment + 30 * 60_000 + 1), null);
});

test("Sofia can offer Max an invitation only once and with agreement from the full cast", () => {
  const attendees = { s: privateRoom, r: privateRoom, v: privateRoom };
  const scene = { zone_id: "clubstallone", participant_ids: ["s", "r", "v"], consent: true,
    intimacy: "ongoing", summary: "Они продолжают разговор." };
  const history = advance([], attendees, 1, scene);
  const moment = Date.parse(checkpoint(1));
  const read = (events, now) => projectSofiaEncounterParticipation(events, "clubstallone", now);
  const entry = read(history, moment);
  const description = "София переглянулась с Романом и Викторией.";
  const invitation = { speakerId: "s", agreedIds: ["s", "r", "v"], text: "Макс, хочешь к нам?" };
  const incomplete = advanceObservedEncounter(history, entry, description, moment + 15_000, {
    ...invitation, agreedIds: ["s", "r"],
  });
  assert.equal(read(incomplete, moment + 15_000).invitation, undefined);
  const invited = advanceObservedEncounter(history, entry, description, moment + 15_000, invitation);
  const next = read(invited, moment + 15_000);
  assert.equal(next.invitation, invitation.text);
  assert.equal(invited[0].invitedMax, true);
  assert.equal(invited[0].details.at(-1), "София пригласила Макса: «Макс, хочешь к нам?».");
  const later = advanceObservedEncounter(invited, next, "Роман дождался ответа и перевёл взгляд на Софию.", moment + 30_000, invitation);
  assert.equal(read(later, moment + 30_000).invitation, invitation.text);
  assert.equal(later[0].details.filter(detail => detail.includes("пригласила Макса")).length, 1);
  const [old] = invited;
  const legacy = [{ ...old, maxInvitation: undefined,
    observation: { ...old.observation, invitation: invitation.text } }];
  const refreshed = advance(legacy, attendees, 2, scene);
  assert.equal(read(refreshed, Date.parse(checkpoint(2))).invitation, invitation.text);
  const changedCast = advance(refreshed, { ...attendees, v: elsewhere }, 3, {
    ...scene, participant_ids: ["s", "r"],
  });
  assert.equal(read(changedCast, Date.parse(checkpoint(3))).invitation, undefined);
  const stillOngoing = advance(refreshed, attendees, 32, scene);
  assert.ok(read(stillOngoing, Date.parse(checkpoint(32))));
  assert.equal(read(stillOngoing, Date.parse(checkpoint(32))).invitation, undefined);
  const finished = advance(refreshed, attendees, 3, { ...scene, intimacy: "finished" });
  assert.equal(read(advance(finished, attendees, 4, scene), Date.parse(checkpoint(4))), null);
});

test("the saved room must match the private encounter report after morning routing", async () => {
  const { mergeResidentPrivatePosition, privateEncounterCheckpointUpdates } = await import("../src/city-private-position.js");
  const { sofiaMorningRoom } = await import("../src/shared-home-presence.js");
  const at = "2026-12-07T08:15:00Z";
  const hall = { private_zone_id: "homehall" };
  const reports = { s: hall, r: hall };
  const options = { recordedAt: at, cityAt: at, maxLocationId: "office" };
  const save = report => mergeResidentPrivatePosition(null, report, at);
  const positions = {
    s: save({ private_zone_id: sofiaMorningRoom(new Date(at), hall.private_zone_id) }),
    r: save(hall),
  };
  assert.equal(positions.s.private_zone_id, "homekitchen");
  assert.equal(advanceSofiaPrivateEncounters([], characters, reports, options)[0].zoneId, "homehall");
  const updates = privateEncounterCheckpointUpdates(reports, positions, at);
  assert.deepEqual(advanceSofiaPrivateEncounters([], characters, updates, options), []);
  const coLocated = { s: save(hall), r: save(hall) };
  assert.equal(advanceSofiaPrivateEncounters([], characters, privateEncounterCheckpointUpdates(reports, coLocated, at), options)[0].zoneId, "homehall");
  assert.deepEqual(advanceSofiaPrivateEncounters([], characters,
    privateEncounterCheckpointUpdates(reports, coLocated, at, id => id === "r"), options), []);
});

test("a confirmed departure closes the encounter even when one participant was omitted", () => {
  const history = advance([], { s: privateRoom, r: privateRoom, v: privateRoom }, 1);
  const next = advance(history, { s: privateRoom, r: elsewhere }, 2);
  assert.equal(next.length, 1);
  assert.equal(next[0].endedAt, checkpoint(2));
});

test("an exact adult meeting ending in its first checkpoint is recalled as completed, not visible now", () => {
  const attendees = { s: privateRoom, r: privateRoom };
  const scene = { zone_id:"clubstallone", participant_ids:["s","r"], consent:true,
    intimacy:"finished", summary:"Они обсудили, хотят ли увидеться снова, и попрощались." };
  const finished = advance([], attendees, 1, scene);
  assert.equal(finished[0].endedAt, checkpoint(1));
  assert.equal(projectSofiaEncounterWitness(finished, "clubstallone", Date.parse(checkpoint(1))), null);
  assert.equal(getSofiaPrivateEncounterMemories(finished, "s")[0].canInitiateDisclosure, true);
  assert.equal(getSofiaPrivateEncounterMemories(finished, "m").length, 0);
  assert.deepEqual(advance(finished, attendees, 2, scene),finished);
  assert.deepEqual(advance(finished, attendees, 2),finished);
  const left = advance(finished, {s:elsewhere,r:elsewhere}, 3);
  assert.equal(advance(left, attendees, 4, {...scene,summary:"София и Роман снова встретились вечером."}).length,2);
  assert.notEqual(advance([], attendees, 1, {...scene, participant_ids:["s","r","v"]})[0].intimate,true);
  assert.notEqual(advance([], attendees, 1, {...scene, consent:false})[0].intimate,true);
});
