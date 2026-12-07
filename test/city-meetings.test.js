import test from "node:test";
import assert from "node:assert/strict";
import { buildCityMeeting, cityMeetingButtons } from "../src/city-meetings.js";
import { getCityVisitors } from "../src/city-routines.js";

const character = { id: "00000000-0000-4000-8000-000000000001", name: "София", age: "27" };
const now = new Date("2026-12-07T16:30:00Z");
const base = { character, locationId: "gym", expectedLocationId: "gym", now };

test("a current public meeting provides an ordinary opening scene and valid callback", () => {
  const meeting = buildCityMeeting(base);
  assert.equal(meeting.characterId, character.id);
  assert.match(meeting.scene, /Тренажёрный зал/);
  assert.match(meeting.scene, /отказаться/);
  const buttons = cityMeetingButtons(getCityVisitors([character], "gym", now), "gym");
  assert.equal(buttons.length, 1);
  assert.ok(Buffer.byteLength(buttons[0].callback) <= 64);
});
test("meeting must be available in the current location and schedule", () => {
  assert.equal(buildCityMeeting({...base, expectedLocationId:"mall"}),null);
  assert.equal(buildCityMeeting({...base, now:new Date("2026-12-06T16:30:00Z")}),null);
  assert.equal(buildCityMeeting({...base, locationId:"home",expectedLocationId:"home"}),null);
});
test("invalid character records are rejected", () => {
  for (const patch of [{age:"17"},{age:"121"},{id:"bad"},{name:"Макс"}]) {
    assert.equal(buildCityMeeting({...base, character:{...character,...patch}}),null);
  }
});

test("confirmed shared home allows ordinary Sofia dialogue, but not forecasts or unrelated residents",()=>{
 const home={...base,locationId:"home",expectedLocationId:"home"};
 assert.equal(buildCityMeeting(home),null);
 const meeting=buildCityMeeting({...home,confirmedSharedHome:true});
 assert.equal(meeting.characterId,character.id);
 assert.match(meeting.scene,/общий дом/);
 assert.equal(buildCityMeeting({...home,confirmedSharedHome:true,character:{...character,name:"Анна"}}),null);
 assert.equal(buildCityMeeting({...home,confirmedSharedHome:true,initiatedByCharacter:true}),null);
 assert.equal(buildCityMeeting({...home,confirmedSharedHome:true,expectedLocationId:"gym"}),null);
 assert.equal(buildCityMeeting({...home,confirmedSharedHome:true,character:{...character,age:17}}),null);
});
