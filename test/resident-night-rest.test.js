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
