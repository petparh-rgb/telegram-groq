import test from "node:test";
import assert from "node:assert/strict";
import { sharedHomeAt, confirmedSharedHome, ownLocationReply, sharedHomeContext, sharedHomePresence, sofiaMorningRoom } from "../src/shared-home-presence.js";
test("shared home is a fresh explicit observation, never a schedule or private room inference",()=>{
 const sofia={id:"s",name:"София"}, other={id:"x",name:"Анна"}, at="2026-12-06T12:00:00Z", now=new Date("2026-12-06T12:10:00Z");
 assert.equal(sharedHomeAt(sofia,{location:"Дом"},null,at),at);
 assert.equal(sharedHomeAt(sofia,{location:"Дом",public_location_id:"gym"},null,at),null);
 assert.equal(sharedHomeAt(sofia,{location:"Дом",private_zone_id:"gymshower"},null,at),null);
 assert.equal(sharedHomeAt(other,{location:"Дом"},null,at),null);
 assert.equal(sharedHomeAt(sofia,null,{shared_home_at:at},now.toISOString()),at);
 const row={world_state:{per_character:{s:{shared_home_at:at}}}};
 assert.equal(confirmedSharedHome(row,sofia,now),true);
 assert.equal(confirmedSharedHome(row,sofia,new Date("2026-12-06T15:00:00Z")),false);
 assert.equal(ownLocationReply(row,sofia,"Ты дома?",now),"Я дома.");
 assert.equal(ownLocationReply(row,sofia,"Что было дома?",now),null);
 assert.equal(confirmedSharedHome({world_state:{per_character:{s:{location:"Дом"}}}},sofia,now),false);
});
test("a morning home observation expires at 10:00 on the accelerated city clock", () => {
  const sofia = { id: "s", name: "София" };
  const at = Date.parse("2026-12-06T08:00:00Z");
  const row = { world_state: {
    city_clock: { realAnchorMs: at, cityAnchorMs: Date.parse("2026-12-06T09:56:00Z"), rate: 4, revision: 1 },
    per_character: { s: { shared_home_at: new Date(at).toISOString(), shared_home_morning: true } },
  } };
  assert.equal(confirmedSharedHome(row, sofia, new Date(at + 59_999)), true);
  assert.equal(confirmedSharedHome(row, sofia, new Date(at + 60_000)), false);
});

test("a fresh public observation takes precedence over the morning routine", () => {
  const sofia = { id: "s", name: "София" };
  const row = { world_state: { per_character: {
    s: { public_location_id: "cafe", public_location_at: "2026-12-06T05:55:00Z" },
  } } };
  const before = new Date("2026-12-06T05:59:59Z");
  const morning = new Date("2026-12-06T06:00:00Z");
  assert.match(ownLocationReply(row, sofia, "Ты где?", before), /кафе/iu);
  assert.equal(ownLocationReply(row, sofia, "Ты где?", morning), "Я сейчас в кафе.");
  assert.match(sharedHomeContext(row, sofia, morning), /кафе/iu);
  assert.equal(sharedHomePresence(row,sofia,morning),null);
  assert.equal(confirmedSharedHome(row, sofia, morning), false);
});

test("Sofia can be displayed at the shared home as soon as the city reaches 06:00", () => {
  const sofia = { id: "s", name: "София" };
  const at = Date.parse("2026-12-06T08:00:00Z");
  const world = { world_state: {
    city_clock: { realAnchorMs: at - 60_000, cityAnchorMs: Date.parse("2026-12-06T05:56:00Z"), rate: 4, revision: 1 },
  } };
  assert.equal(sharedHomePresence(world, sofia, new Date(at - 1)), null);
  assert.equal(sharedHomePresence(world, sofia, new Date(at)), "scheduled");
  assert.doesNotMatch(ownLocationReply(world,sofia,"Ты дома?",new Date(at)),/я дома/iu);
  assert.equal(sharedHomePresence(world, { id: "r", name: "Роман" }, new Date(at)), null);
  assert.equal(sharedHomePresence(world, sofia, new Date(at + 3_600_000)), null);
});

test("a confirmed kitchen can be named but bathroom activity stays private", () => {
  const sofia = { id: "s", name: "София" };
  const now = new Date("2026-12-06T14:10:00Z");
  const person = { private_zone_id: "homekitchen", private_zone_at: now.toISOString() };
  const world = state => ({ world_state: { per_character: { s: state } } });
  assert.equal(sharedHomePresence(world(person), sofia, now), "confirmed");
  assert.equal(ownLocationReply(world(person), sofia, "Ты где?", now), "Я дома. Сейчас я здесь: «Кухня».");
  assert.equal(ownLocationReply(world({...person,private_zone_id:"homebathroom"}), sofia, "Ты где?", now),"Я дома.");
  assert.equal(sharedHomePresence(world({ ...person, private_zone_id: "gymshower" }), sofia, now), null);
  assert.equal(sharedHomePresence(world({ ...person, living_world_trip_id: "trip" }), sofia, now), null);
  assert.equal(sharedHomePresence(world(person), sofia, new Date(now.getTime() + 7200001)), null);
});

test("routine home positions progress through rooms instead of holding the entrance", () => {
  const room = (hour, position = "homehall", scene) =>
    sofiaMorningRoom(new Date(Date.UTC(2026, 11, 6, hour)), position, scene);
  assert.deepEqual([room(6), room(7), room(9)], ["homebedroom", "homekitchen", "homeliving"]);
  assert.equal(room(8, "homebathroom"), "homebathroom");
  assert.equal(room(8, "homehall", "homehall"), "homehall");
});
