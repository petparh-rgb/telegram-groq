import test from "node:test";
import assert from "node:assert/strict";
import { advanceSofiaPrivateEncounters, getSofiaPrivateEncounterMemories, privateEncounterZone, projectSofiaEncounterWitness, projectSofiaPrivateEncounters } from "../src/sofia-private-encounters.js";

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

test("toilets and showers are encounter zones; home scenes require Max to be at work", () => {
  for (const zone of ["parkrestroom", "caferestroom", "officerestroom", "mallrestroom", "gymrestroom",
    "gymshower", "restroom", "waterrestroom", "clubrestroom", "clubstallone", "homebathroom", "homebedroom"]) {
    assert.equal(privateEncounterZone(zone), zone);
  }
  const updates = { s: { private_zone_id: "homebedroom" }, r: { private_zone_id: "homebedroom" } };
  const at = (history, maxLocationId, minute) => advanceSofiaPrivateEncounters(history, characters, updates, {
    recordedAt: checkpoint(minute), cityAt: checkpoint(minute), maxLocationId,
  });
  assert.deepEqual(at([], null, 1), []);
  assert.deepEqual(at([], "home", 1), []);
  assert.deepEqual(at([], "center", 1), []);
  const history = at([], "officework", 2);
  assert.equal(history[0].zoneId, "homebedroom");
  assert.equal(at(history, null, 3)[0].endedAt, null);
  const closed = at(history, "homehall", 4);
  assert.equal(closed.length, 1);
  assert.equal(closed[0].endedAt, checkpoint(4));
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
