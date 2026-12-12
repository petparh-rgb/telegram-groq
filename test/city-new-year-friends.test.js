import test from "node:test";
import assert from "node:assert/strict";
import {getCityZoneRoutine} from "../src/city-routines.js";
import {cityHolidayCalendar} from "../src/city-holiday-season.js";
import {CITY_NEW_YEAR_FRIENDS,cityNewYearFriendsAt,allowNewYearPrivateScene} from "../src/night-club.js";
const roster=[
 {id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:28},
 {id:"5cd10d42-9b81-401b-91f1-ac6c96bdaf64",name:"Алина",age:28},
 {id:"0129819b-5b1b-4509-bca6-8b4fc08f99ca",name:"Артём",age:31},
 {id:"b8b7189f-29d0-4f06-8a43-d91912128f5f",name:"Роман",age:32},
];
test("named adult friends share the midnight lounge objective, not guaranteed attendance",()=>{
 for(const y of [2026,2027,2030]){
  for(const person of roster){
   assert.equal(getCityZoneRoutine(person,new Date(Date.UTC(y,11,31,23,29))).locationId,"clubdance");
   assert.equal(getCityZoneRoutine(person,new Date(Date.UTC(y,11,31,23,30))).locationId,"clublounge");
   assert.equal(getCityZoneRoutine(person,new Date(Date.UTC(y+1,0,1))).locationId,"clublounge");
   assert.equal(getCityZoneRoutine(person,new Date(Date.UTC(y+1,0,1,1))).locationId,"clubdance");
  }
  assert.equal(cityNewYearFriendsAt({...roster[0],id:"another-sofia"},new Date(Date.UTC(y+1,0,1))),null);
  assert.equal(cityNewYearFriendsAt({...roster[0],age:17},new Date(Date.UTC(y+1,0,1))),null);
 }
 assert.deepEqual(CITY_NEW_YEAR_FRIENDS,roster.map(p=>p.id));
});
test("drinking never establishes intimacy during the holiday even if model reports consent",()=>{
 const cityStart=Date.UTC(2026,11,31,23),cityEnd=Date.UTC(2027,0,1,1),[sofia,,artem]=CITY_NEW_YEAR_FRIENDS;
 const scene={intimacy:"ongoing",consent:true,participant_ids:[sofia,artem]};
 const fixture={characters:roster,cityStart,cityEnd};
 assert.equal(allowNewYearPrivateScene(scene,fixture),true);
 assert.equal(allowNewYearPrivateScene(scene,{...fixture,prior:{[artem]:{level:25,cityAtMs:cityStart}}}),false);
 const operations=[{character_id:sofia,event_index:0,location_id:"clublounge",type:"drink",drinks:1}];
 const events=[{participant_ids:[sofia],description:"София выпила коктейль в лаунже",hours_ago:1}];
 assert.equal(allowNewYearPrivateScene(scene,{...fixture,operations,events}),false);
 assert.equal(allowNewYearPrivateScene({...scene,intimacy:"none"},{...fixture,operations,events}),true);
 assert.equal(allowNewYearPrivateScene(scene,{...fixture,operations,events:[]}),true);
 assert.equal(allowNewYearPrivateScene(scene,{...fixture,prior:{[CITY_NEW_YEAR_FRIENDS[1]]:{level:25,cityAtMs:cityStart}}}),true);
});
test("calendar shows the named plan but never marks it as attended",()=>{
 const now=new Date("2026-12-31T23:00:00Z");
 const entry=cityHolidayCalendar(now,roster).find(x=>x.locationName==="Ночной клуб · лаунж");
 assert.match(entry.activity,/запланировано/);
 assert.equal(entry.startsAt,"2026-12-31T23:30:00.000Z");
 assert.ok(!cityHolidayCalendar(now,roster.slice(0,3)).some(x=>x.locationName==="Ночной клуб · лаунж"));
 assert.ok(!cityHolidayCalendar(new Date("2027-01-01T01:00:00Z"),roster).some(x=>x.locationName==="Ночной клуб · лаунж"));
});
