import test from "node:test";
import assert from "node:assert/strict";
import { projectSofiaCityStatus } from "../src/sofia-city-status.js";

const sofia = { id: "s", name: "София", age: 30 };
const roman = { id: "r", name: "Роман", age: 32 };
const now = new Date("2026-12-07T22:42:00Z");
const at = new Date(now.getTime() - 60_000).toISOString();
const read = (people, extra = {}) => projectSofiaCityStatus({
  row: { world_state: { per_character: people } }, roster: [sofia, roman],
  now, cityNow: now, currentId: "homehall", ...extra,
});

test("an expired morning forecast never presents Sofia as currently at home", () => {
  const status = read({ s: { shared_home_at: at, current_activity: "Дома по расписанию", last_background_update_at: at } });
  assert.notEqual(status.location, "Дом");
  assert.notEqual(status.activity, "Дома по расписанию");
  assert.deepEqual(status.nearby, []);
});

test("Sofia's location, activity and same-checkpoint company come from confirmed observations", () => {
  const position = { public_location_id: "cafe", public_location_at: at, last_background_update_at: at };
  const observations = { s: { ...position, current_activity: "Пьёт кофе" }, r: position };
  const status = read(observations);
  assert.equal(status.status, "confirmed");
  assert.equal(status.location, "Кафе · помещение не подтверждено");
  assert.equal(status.activity, "Пьёт кофе");
  assert.deepEqual(status.nearby, ["Роман"]);
  assert.deepEqual(read(observations, { blocked: id => id === "r" }).nearby, []);
  assert.deepEqual(read({ ...observations, r: { ...position, public_location_at: now.toISOString() } }).nearby, []);
});

test("Sofia’s shared-home room is visible from town without revealing private activity or company", () => {
  const room = { private_zone_id: "homekitchen", private_zone_at: at, last_background_update_at: at };
  const people = { s: room, r: room };
  assert.deepEqual(read(people).nearby, []);
  const remote = read({ ...people, s: { ...room, current_activity: "Заваривает чай" } }, { currentId: "center" });
  assert.equal(remote.location, "Дом / Кухня");
  assert.equal(remote.status, "confirmed");
  assert.equal(remote.activity, "");
  assert.deepEqual(remote.nearby, []);
  const witnessedEncounter = { locationId: "homekitchen", characterIds: ["s", "r"], text: "Обсуждают планы на вечер." };
  const inside = read(people, { currentId: "homekitchen", witnessedEncounter });
  assert.equal(inside.location, "Дом / Кухня");
  assert.deepEqual(inside.nearby, ["Роман"]);
  assert.equal(inside.activity, witnessedEncounter.text);
});

test("an observed building is not mistaken for an exact room", () => {
  const atPlace = id => read({ s: { public_location_id: id, public_location_at: at } });
  assert.match(atPlace("clubbar").location, /^Ночной клуб \/ .*бар/iu);
  assert.equal(atPlace("nightclub").location, "Ночной клуб · помещение не подтверждено");
  assert.doesNotMatch(atPlace("clubrestroom").location, /туалет|уборная/iu);
});

test("room visibility respects freshness, active scene blocks and private rooms outside home", () => {
  const room = { private_zone_id: "homekitchen", private_zone_at: at };
  const away = { currentId: "center" };
  assert.equal(read({ s: { shared_home_at: at } }, away).location, "Дом · комната не подтверждена");
  for (const [position, extra] of [
    [{ ...room, private_zone_at: new Date(now.getTime() - 3*3600000).toISOString() }, {}],
    [{ ...room, private_zone_at: new Date(now.getTime() + 1).toISOString() }, {}],
    [{ ...room, private_zone_id: "clubvip" }, {}],
    [{ ...room, living_world_home_egress: { at } }, {}],
    [room, { blocked: () => true }],
  ]) assert.notEqual(read({ s: position }, { ...away, ...extra }).status, "confirmed");
  const world = {per_character: {s: { living_world_trip_id: "trip-1" }},
    living_world_execution: {journeys: {s: {id: "trip-1", toId: "homekitchen"}}}};
  const transit = read({}, { ...away, row: { world_state: world } });
  assert.equal(transit.status, "transit");
  assert.equal(transit.location, "");
});
