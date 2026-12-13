import test from "node:test";
import assert from "node:assert/strict";
import { buildCityMeeting, cityMeetingButtons, cityMeetingSceneForDisplay, localPrivateMeetingPresence } from "../src/city-meetings.js";
import { CITY_ZONE_GROUPS } from "../src/city-zones.js";
import { resolveCityStoryStage } from "../src/city-story-stage.js";
import { formatRoutineReplyContext, getCityVisitors } from "../src/city-routines.js";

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
 assert.equal(resolveCityStoryStage(meeting)?.id,"homehall");
 for (const room of CITY_ZONE_GROUPS.home) {
   const request = { ...home, locationId: room.id, expectedLocationId: room.id };
   for(const flag of ["confirmedSharedHome","scheduledSharedHome"]){
     const invited=buildCityMeeting({ ...request, [flag]: true });
     assert.equal(invited.homeInvitation,true);
     assert.equal(resolveCityStoryStage(invited)?.id,room.id);
     assert.match(invited.scene,/Не подтверждено, что София уже в этой комнате/);
     assert.ok(cityMeetingSceneForDisplay(invited.title,invited.scene).startsWith(room.name+"."));
   }
   const here=buildCityMeeting({...request,presence:{characterId:character.id,presenceSource:"local_confirmed",locationId:room.id}});
   assert.equal(here.homeInvitation,undefined);
   assert.match(here.scene,/в одной комнате/);
   assert.equal(resolveCityStoryStage(here)?.id,room.id);
   assert.equal(buildCityMeeting(request), null);
 }

 assert.equal(buildCityMeeting({...home,confirmedSharedHome:true,character:{...character,name:"Анна"}}),null);
 assert.equal(buildCityMeeting({...home,confirmedSharedHome:true,initiatedByCharacter:true}),null);
 assert.equal(buildCityMeeting({...home,confirmedSharedHome:true,expectedLocationId:"gym"}),null);
 assert.equal(buildCityMeeting({...home,confirmedSharedHome:true,character:{...character,age:17}}),null);
});

test("any registered adult can start a local ordinary conversation from an exact confirmed private room",()=>{
 const resident={...character,name:"Анна"};
 const person={private_zone_id:"homeliving",last_background_update_at:now.toISOString()};
 const args={character:resident,person,locationId:"homeliving",now};
 const presence=localPrivateMeetingPresence(args);
 assert.equal(presence?.presenceSource,"local_confirmed");
 assert.ok(buildCityMeeting({...base,character:resident,locationId:"homeliving",expectedLocationId:"homeliving",presence}));
 for(const patch of [{locationId:"homekitchen"},{blocked:true},{person:{...person,public_location_id:"park"}},{person:{...person,living_world_trip_id:"lw-1"}},{now:new Date(now.getTime()+7200001)},{character:{...resident,age:17}}]){
  assert.equal(localPrivateMeetingPresence({...args,...patch}),null);
 }
 assert.equal(buildCityMeeting({...base,character:resident,locationId:"homekitchen",expectedLocationId:"homekitchen",presence}),null);
 assert.equal(buildCityMeeting({...base,character:resident,locationId:"homeliving",expectedLocationId:"homeliving",presence:{...presence,presenceSource:"schedule"}}),null);
 const localInitiative={...base,character:resident,locationId:"homeliving",expectedLocationId:"homeliving",presence,initiatedByCharacter:true};
 assert.match(buildCityMeeting(localInitiative).scene,/Анна начинает разговор; Макс ещё не ответил/);
 assert.equal(buildCityMeeting({...localInitiative,locationId:"homebedroom",expectedLocationId:"homebedroom",presence:{...presence,locationId:"homebedroom"}}),null);
});

test("Sofia's home schedule lets Max call out without inventing confirmed presence", () => {
  const request = { ...base, locationId: "homehall", expectedLocationId: "homehall", scheduledSharedHome: true };
  const meeting = buildCityMeeting(request);
  assert.equal(meeting.characterId, character.id);
  assert.match(meeting.scene, /Макс может позвать её/);
  assert.match(meeting.scene, /Точная позиция не подтверждена/i);
  assert.equal(buildCityMeeting({ ...request, expectedLocationId: "homekitchen" }), null);
  assert.equal(buildCityMeeting({ ...request, initiatedByCharacter: true }), null);
  assert.equal(buildCityMeeting({ ...request, locationId: "gymshower", expectedLocationId: "gymshower" }), null);
});

test("the transcript shows a readable opening for existing generated home stories", () => {
  for (const confirmed of [true, false]) {
    const meeting = buildCityMeeting({ ...base, locationId: "homehall", expectedLocationId: "homehall",
      confirmedSharedHome: confirmed, scheduledSharedHome: !confirmed });
    assert.match(meeting.scene, /Не приписывай Максу/);
    const display = cityMeetingSceneForDisplay(meeting.title, meeting.scene);
    assert.doesNotMatch(display, /Не приписывай|Покажи ответ|Продолжай/);
    assert.match(display, confirmed ? /София дома, но её присутствие/ : /По распорядку/);
    assert.equal(cityMeetingSceneForDisplay("Моя история", meeting.scene), meeting.scene);
  }
  assert.equal(cityMeetingSceneForDisplay("Разговор дома — София", "Моя обстановка"), "Моя обстановка");
  assert.match(cityMeetingSceneForDisplay("Разговор дома — София", "Локация: общий дом Макса и Софии. Они находятся дома одновременно. Дополнительные инструкции."),/Макс и София дома/);
});

test("dialogue context uses Sofia's city clock and distinguishes plans from observations", () => {
  const context = formatRoutineReplyContext(character, new Date("2026-12-07T11:55:00Z"));
  assert.match(context, /11:55/);
  assert.match(context, /Рабочие дела/);
  assert.match(context, /ответь по существу от первого лица/);
  assert.match(context, /не подтверждает, где ты сейчас/);
});

test("other residents receive their own routine and readable city meeting openings", () => {
  const roman = { ...character, name: "Роман" };
  const time = new Date("2026-12-07T11:55:00Z");
  const context = formatRoutineReplyContext(roman, time);
  assert.match(context, /11:55.*Работа в зале/);
  assert.doesNotMatch(context, /Рабочие дела/);
  for (const initiatedByCharacter of [true, false]) {
    const meeting = buildCityMeeting({ ...base, character: roman, now: time, initiatedByCharacter });
    const display = cityMeetingSceneForDisplay(meeting.title, meeting.scene);
    assert.match(display, /Тренажёрный зал.*Роман/);
    assert.doesNotMatch(display, /Точную первую реплику|Персонаж вправе|Не приписывай/);
    assert.equal(cityMeetingSceneForDisplay("Моя встреча", meeting.scene), meeting.scene);
  }
  const room = "homeliving";
  const privateMeeting = buildCityMeeting({ ...base, character: roman, locationId: room, expectedLocationId: room,
    presence: { characterId: roman.id, locationId: room, presenceSource: "local_confirmed" } });
  const display = cityMeetingSceneForDisplay(privateMeeting.title, privateMeeting.scene);
  assert.match(display, /Гостиная.*Роман/);
  assert.doesNotMatch(display, /Персонаж самостоятельно решает|Не приписывай/);
});
