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

test("only a toast after actual lounge arrival rolls once, not the schedule or forecasts",async()=>{
 const {advanceNewYearToast,readOwnNewYearToast,newYearFlirtRoll,NEW_YEAR_FLIRT_CHANCE}=await import("../src/living-world/new-year-toast.js");
 const cityMs=Date.UTC(2027,0,1),realMs=cityMs,at=new Date(realMs).toISOString();
 const [sofia,alina,artem,roman]=CITY_NEW_YEAR_FRIENDS;
 const vector=Array.from({length:1000},(_,i)=>"world-"+i);
 const count=vector.filter(id=>newYearFlirtRoll(id,cityMs)<NEW_YEAR_FLIRT_CHANCE).length;
 assert.ok(count>=760&&count<=840,count);
 for(const shouldFlirt of [true,false]){
  const worldId=vector.find(id=>(newYearFlirtRoll(id,cityMs)<NEW_YEAR_FLIRT_CHANCE)===shouldFlirt);
  const scope={worldId,roster,cityMs,realMs};
  const planned={per_character:Object.fromEntries(CITY_NEW_YEAR_FRIENDS.map(id=>[id,{public_location_id:"clublounge",public_location_at:at}]))};
  assert.equal(advanceNewYearToast({...scope,world:planned}),planned);
  const journal=[sofia,alina,artem].map(actorId=>({worldId,actorId,cityMs,locationId:"clublounge",type:"arrive",recordedAt:at}));
  const world={...planned,living_world_execution:{journal}};
  const absent={...world,living_world_execution:{journal:[...journal,{worldId,actorId:artem,type:"depart"}]}};
  assert.equal(advanceNewYearToast({...scope,world:absent}),absent);
  const next=advanceNewYearToast({...scope,world});
  assert.equal(next.living_world_new_year_toast.targetId,shouldFlirt?artem:null);
  assert.equal(advanceNewYearToast({...scope,world:next}),next);
  assert.equal(readOwnNewYearToast({...scope,world:next,actorId:alina}).length,1);
  assert.equal(readOwnNewYearToast({...scope,world:next,actorId:sofia}).length,shouldFlirt?2:1);
  for(const actorId of ["max",roman]){
   assert.deepEqual(readOwnNewYearToast({...scope,world:next,actorId}),[]);
  }
 }
});

test("the same immutable toast survives later seasons and narrative checkpoint, only for actual participants",async()=>{
 const {advanceNewYearToast,readOwnNewYearToast,preserveNewYearMemory}=await import("../src/living-world/new-year-toast.js");
 const [sofia,alina,artem,roman]=CITY_NEW_YEAR_FRIENDS;
 const worldId="holiday-durable-fixture";
 const write=(world,year,ids)=>{
  const at=Date.UTC(year,0,1),stamp=new Date(at).toISOString();
  const next={...world,per_character:Object.fromEntries(ids.map(id=>[id,{public_location_id:"clublounge",public_location_at:stamp}])),
   living_world_execution:{journal:ids.map(actorId=>({worldId,actorId,cityMs:at,locationId:"clublounge",type:"arrive",recordedAt:stamp}))}};
  return advanceNewYearToast({world:next,worldId,roster,cityMs:at,realMs:at});
 };
 const first=write({},2027,[sofia,alina,artem]);
 const later=write(first,2028,[sofia,roman]);
 const checkpoint={living_world_new_year_arrivals:{old:true},other:"unchanged"};
 preserveNewYearMemory(checkpoint,later);
 const own=actorId=>readOwnNewYearToast({world:checkpoint,worldId,actorId,realMs:Date.UTC(2028,0,2),includeArchive:true}).filter(x=>x.id.startsWith("ny-toast-"));
 assert.deepEqual(own(sofia).map(row=>row.id),["ny-toast-"+Date.UTC(2027,0,1),"ny-toast-"+Date.UTC(2028,0,1)]);
 for(const actorId of [alina,artem])assert.equal(own(actorId)[0].text,own(sofia)[0].text);
 assert.equal(own(roman).length,1);assert.equal(own(roman)[0].text,own(sofia)[1].text);
 assert.deepEqual(own("max"),[]);
 assert.equal(checkpoint.other,"unchanged");
 assert.equal(checkpoint.living_world_new_year_arrivals,undefined);
});
