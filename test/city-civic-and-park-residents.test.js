import test from "node:test";
import assert from "node:assert/strict";
import {getCityRoutine,getCityZoneRoutine,getCityVisitors,isNightParkResident,isNightParkWindow,personalOuting,residentPublicLocationAllowed} from "../src/city-routines.js";

const at = time => new Date("2026-12-08T" + time + "Z"); // Tuesday, city clock wall-time
const sample = (profile_key, schedule_location, schedule_start, schedule_end, schedule_days = [1,2,3,4,5]) => ({
  id:profile_key,name:"Новый житель",age:"28",citySchedule:{profile_key,schedule_location,schedule_start,schedule_end,schedule_days,schedule_activity:"Личные дела"},
});

test("registered mayor and bank staff are discoverable during their shifts", () => {
  for (const [key,venue,start,end] of [["city-mayor","cityhall",9,17],["city-banker","bank",10,17],["city-bank-teller","bank",9,18],["city-bank-adviser","bank",11,19]]) {
    const person = sample(key,venue,start,end);
    assert.equal(getCityRoutine(person,at("12:00")).locationId,venue);
    assert.equal(getCityVisitors([person],venue,at("12:00"))[0]?.characterId,key);
    assert.notEqual(getCityRoutine(person,at(String(end).padStart(2,"0")+":00"))?.locationId,venue);
  }
});

test("both adult night residents appear in the main park exactly between 22 and 06 city time", () => {
  for (const key of ["night-park-lika","night-park-timur"]) {
    const person = sample(key,"park",22,6,[0,1,2,3,4,5,6]);
    assert.equal(isNightParkResident(person),true);
    for(const time of ["22:00","23:59","00:00","05:59"]) {
      assert.equal(isNightParkWindow(at(time)),true);
      assert.equal(getCityZoneRoutine(person,at(time))?.locationId,"park");
      assert.deepEqual(getCityVisitors([person],"park",at(time)).map(r=>r.characterId),[person.id]);
    }
    for(const time of ["06:00","13:00","21:59"]) {
      assert.equal(getCityZoneRoutine(person,at(time)),null);
      assert.equal(personalOuting(person,at(time),true),null);
      assert.equal(residentPublicLocationAllowed(person,"park",at(time)),false);
    }
    // A prior observed location cannot make them discoverable in a bedroom,
    // a restaurant, or the park's private areas.
    assert.equal(residentPublicLocationAllowed(person,"parkalley",at("22:01")),true);
    for (const loc of ["bank","restaurant","homebedroom","parkrestroom",undefined]) {
      assert.equal(residentPublicLocationAllowed(person,loc,at("22:01")),false);
    }
    assert.equal(getCityRoutine({...person,age:"17"},at("22:01")),null);
  }
});

test("the night-only rule is stable across renames and does not apply by name alone", () => {
  const unrelated = {...sample("another-key","cafe",10,14),name:"Лика Ветрова"};
  assert.equal(isNightParkResident(unrelated),false);
  assert.equal(residentPublicLocationAllowed(unrelated,"restaurant",at("15:00")),true);
  assert.equal(isNightParkWindow(new Date("invalid")),false);
});
