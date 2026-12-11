import test from "node:test";
import assert from "node:assert/strict";
import {getCityZoneRoutine} from "../src/city-routines.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {readFileSync} from "node:fs";

const at = time => new Date("2026-12-08T" + time + "Z"); // Tuesday, city clock wall-time
const roster=[
 ["city-police-officer","Павел Крылов","cityhall",8,16],
 ["city-prosecutor","Марина Соколова","officework",9,17],
 ["city-judge","Илья Миронов","officework",10,16],
 ["city-journalist","Дарья Лебедева","officework",10,18],
];
const seed=readFileSync(new URL("../sql/city-civic-profession-residents.sql",import.meta.url),"utf8");

test("new civic roles have stable keys, distinct addresses and public weekday shifts",()=>{
 const addresses=roster.map(([profile_key,name,schedule_location,schedule_start,schedule_end])=>{
  assert.ok(seed.includes("'"+profile_key+"'")); // static keys in the pinned seed
  const p={id:profile_key,name,age:"40",citySchedule:{profile_key,schedule_location,schedule_start,schedule_end,schedule_days:[1,2,3,4,5],schedule_activity:"Работает с документами"}};
  assert.equal(getCityZoneRoutine(p,at("12:00"))?.locationId,schedule_location);
  assert.notEqual(getCityZoneRoutine(p,at("02:00"))?.locationId,schedule_location);
  const a=cityResidentAddresses("world-test",p);
  assert.equal(a.work.locationId,schedule_location);
  assert.equal(a.home.locationId,"residential");
  return a;
 });
 assert.equal(new Set(addresses.map(a=>a.home.unitId)).size,4);
 assert.equal(new Set(addresses.map(a=>a.work.id)).size,4);
 assert.equal(addresses[3].work.label,"Редакция городских новостей");
});
