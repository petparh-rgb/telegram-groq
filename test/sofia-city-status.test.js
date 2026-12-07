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
  assert.equal(status.location, "Кафе");
  assert.equal(status.activity, "Пьёт кофе");
  assert.deepEqual(status.nearby, ["Роман"]);
  assert.deepEqual(read(observations, { blocked: id => id === "r" }).nearby, []);
  assert.deepEqual(read({ ...observations, r: { ...position, public_location_at: now.toISOString() } }).nearby, []);
});

test("the card only shows a private room and company from Max's actual room", () => {
  const room = { private_zone_id: "homekitchen", private_zone_at: at, last_background_update_at: at };
  const people = { s: room, r: room };
  assert.deepEqual(read(people).nearby, []);
  assert.notEqual(read(people).location, "Кухня");
  const witnessedEncounter = { locationId: "homekitchen", characterIds: ["s", "r"], text: "Обсуждают планы на вечер." };
  const inside = read(people, { currentId: "homekitchen", witnessedEncounter });
  assert.equal(inside.location, "Кухня");
  assert.deepEqual(inside.nearby, ["Роман"]);
  assert.equal(inside.activity, witnessedEncounter.text);
});
