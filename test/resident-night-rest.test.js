import test from "node:test";
import assert from "node:assert/strict";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {getCityRoutine} from "../src/city-routines.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
import {projectWorldLocation} from "../src/city-world-location.js";
const worldId="world",night=Date.parse("2026-12-11T03:00:00Z");
const base={id:"resident",name:"Дмитрий",age:35,profession:"Врач"};
const person={...base,cityAddresses:cityResidentAddresses(worldId,base)};
const tick=(world,at,roster=[person])=>advanceLivePublicMovement({world,worldId,roster,realMs:at,cityMs:at,lastSimulatedAt:new Date(night-60000).toISOString(),expandedZones:true});
const position=(loc,at=night)=>({public_location_id:loc,public_location_at:new Date(at).toISOString()});
test("night rest is private, requires the residential arrival and has a usable morning route",()=>{
 const departure=tick({per_character:{resident:position("center")}},night);
 assert.equal(departure.departures,1);
 assert.equal(departure.world.per_character.resident.living_world_home_rest,null);
 const arrival=tick(departure.world,night+6*60000);
 assert.equal(arrival.arrivals,1);
 assert.equal(arrival.world.per_character.resident.living_world_home_rest.unitId,person.cityAddresses.home.unitId);
 assert.equal(projectWorldLocation({world_state:arrival.world},"resident",new Date(night+6*60000)),null);
 const morning=tick(arrival.world,Date.parse("2026-12-11T08:30:00Z"));
 assert.equal(morning.departures,1);
 assert.equal(morning.world.per_character.resident.living_world_home_rest,null);
 assert.notEqual(morning.world.living_world_execution.journeys.resident.toId,person.cityAddresses.home.unitId);
});
test("a confirmed visit in an open club and a night shift both override home rest",()=>{
 const t=Date.parse("2026-12-11T03:20:00Z");
 const outing=tick({per_character:{resident:position("clubbar",t)}},t);
 assert.equal(outing.departures,0);
 assert.equal(outing.world.per_character.resident.living_world_home_rest,undefined);
 const shiftBase={...base,citySchedule:{profile_key:"denis_bartender",schedule_days:[4],schedule_start:22,schedule_end:5,schedule_location:"clubbar",schedule_activity:"Работает за баром"}};
 const shift={...shiftBase,cityAddresses:cityResidentAddresses(worldId,shiftBase)};
 assert.equal(getCityRoutine(shift,new Date(t)).activity,"Работает за баром");
 assert.equal(getCityRoutine(shift,new Date(t)).plannedHomeRest,undefined);
 assert.ok(getCityRoutine(person,new Date(t)).plannedHomeRest);
});

test("legacy home survives the night then travels without inventing public presence or an arrival",()=>{
 const checkpoint={per_character:{resident:{location:"Дом",public_location_id:null,public_location_at:null}}};
 const sleep=tick(checkpoint,night);
 assert.equal(sleep.arrivals,0);
 assert.equal(sleep.departures,0);
 assert.equal(sleep.world.per_character.resident.living_world_home_rest.unitId,person.cityAddresses.home.unitId);
 const t=Date.parse("2026-12-11T08:30:00Z");
 const morning=tick(sleep.world,t);
 assert.equal(morning.departures,1);
 assert.equal(morning.arrivals,0);
 assert.equal(morning.world.living_world_execution.journeys.resident.fromId,"residential");
 assert.equal(projectWorldLocation({world_state:morning.world},"resident",new Date(t)),null);
 assert.doesNotMatch(JSON.stringify(morning.world.living_world_execution.journal),/flat-/u);
});

test("legacy home unblocks daytime departure, but missing or conflicting evidence stays unknown",()=>{
 const t=Date.parse("2026-12-11T12:00:00Z");
 const start={location:"Дома",public_location_id:null,public_location_at:null};
 const move=tick({per_character:{resident:start}},t);
 assert.equal(move.departures,1);
 assert.equal(move.arrivals,0);
 assert.equal(move.world.per_character.resident.living_world_last_public_position,undefined);
 assert.equal(move.world.living_world_execution.journeys.resident.fromId,"residential");
 for(const [state,profile] of [
  [{...start,location:"Местоположение не подтверждено"},person],
  [{...start,private_zone_id:"hotelroom"},person],
  [{...start,living_world_vacation_id:"away"},person],
  [start,base],
 ]){
  assert.equal(tick({per_character:{resident:state}},t,[profile]).departures,0);
 }
});

const sofiaId="a68131a1-65b5-4fcc-a948-6ac7bc136c70";
const sofiaBase={id:sofiaId,name:"София",age:27,citySchedule:{schedule_days:[1,3,5],schedule_start:10,schedule_end:12,schedule_location:"gymweights",schedule_activity:"Тренировка"}};
const sofia={...sofiaBase,cityAddresses:cityResidentAddresses(worldId,sofiaBase)};
test("Sofia takes real edges to her own hall on an ordinary evening, not a fictional arrival at the district",()=>{
 const at=Date.parse("2026-12-07T22:00:00Z");
 assert.equal(getCityRoutine(sofia,new Date(at-60000)).plannedHomeRest,undefined);
 assert.ok(getCityRoutine(sofia,new Date(at)).plannedHomeRest);
 let world={per_character:{[sofiaId]:position("cafe",at)}};
 const checkpoints=new Set();
 for(let i=0;i<24;i++){
   const time=at+i*6*60000;
   const result=advanceLivePublicMovement({world,worldId,roster:[sofia],cityMs:time,realMs:time,
     lastSimulatedAt:new Date(at-60000).toISOString(),expandedZones:true});
   world=result.world;
   const resident=world.per_character[sofiaId];
   if(resident.public_location_id)checkpoints.add(resident.public_location_id);
   if(resident.living_world_home_rest){
     assert.equal(resident.private_zone_id,"homehall");
     assert.equal(resident.shared_home_morning,false);
     assert.equal(resident.living_world_home_rest.unitId,"home");
     assert.ok(i<20,"Expected a confirmed return by midnight");
     assert.ok(world.living_world_execution.journal.some(e=>e.type==="arrive"&&e.restrictedOrigin));
     assert.ok(checkpoints.has("residential"));
     return;
   }
 }
 assert.fail("Sofia never arrived at home");
});

test("Sofia retires both old strip-club shifts but can still go to the nightclub",()=>{
 const starts=[Date.parse("2026-12-10T22:00:00Z"),Date.parse("2026-12-11T22:00:00Z")];
 for(const start of starts){
   for(const hours of [0,2,7.99]){
     const shift=getCityRoutine(sofia,new Date(start+hours*3600000));
     assert.notEqual(shift.locationId,"stripclub");
     assert.notEqual(shift.sofiaSupplementalShift,true);
   }
   assert.notEqual(getCityRoutine(sofia,new Date(start+8*3600000)).locationId,"stripclub");
 }
 assert.equal(getCityRoutine(sofia,new Date("2026-12-11T10:30:00Z")).locationId,"gym");
 const date=new Date("2027-02-01T22:00:00Z");
 const possible=Array.from({length:28},(_,day)=>new Date(date.getTime()+day*86400000))
   .find(at=>getCityRoutine(sofia,at).locationId==="nightclub");
 assert.ok(possible,"Optional nights out should not be disabled");
 assert.equal(getCityRoutine(sofia,new Date(possible.getTime()+3*3600000)).locationId,"nightclub");
 assert.ok(getCityRoutine(sofia,new Date(possible.getTime()+4*3600000)).plannedHomeRest);
 const after=tick({per_character:{[sofiaId]:position("clubbar",possible.getTime()+4*3600000)}},
   possible.getTime()+4*3600000,[sofia]);
 assert.equal(after.departures,1,"A fresh nightclub position should not keep her out until 06:00 by default");
});
