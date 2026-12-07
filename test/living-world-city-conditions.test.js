import test from "node:test";
import assert from "node:assert/strict";
import {readCityConditions,cityEntryAllowed,readObservedCrowding,applyCityConditionsRoutine} from "../src/living-world/city-conditions.js";
import {findDecisionRoute} from "../src/living-world/resident-planner.js";
const H=3600000,DAY=24*H,t=Date.parse("2026-12-07T00:00:00Z"),worldId="w";
const hours=Array.from({length:60*24},(_,i)=>t+i*H);
const wet=hours.find(at=>["rain","heavy_rain"].includes(readCityConditions({worldId,cityMs:at}).weather));
const closed=hours.find(at=>readCityConditions({worldId,cityMs:at}).restrictions.length);
test("conditions are stable and fictional; temporary venue pause has exact bounds",()=>{
 assert.ok(Number.isFinite(wet));assert.ok(Number.isFinite(closed));
 const c=readCityConditions({worldId,cityMs:closed});
 assert.deepEqual(readCityConditions({worldId,cityMs:closed}),c);
 const r=c.restrictions[0];
 assert.equal(cityEntryAllowed(worldId,r.location_id,r.startsAt-1),true);
 assert.equal(cityEntryAllowed(worldId,r.location_id,r.startsAt),false);
 assert.equal(cityEntryAllowed(worldId,r.location_id,r.endsAt),true);
 assert.equal(cityEntryAllowed(worldId,"center",closed),true);
 assert.deepEqual(findDecisionRoute("center",r.location_id,closed,{entryAllowed:(id,at)=>cityEntryAllowed(worldId,id,at)}),[]);
 assert.deepEqual(findDecisionRoute(r.location_id,"center",closed,{entryAllowed:(id,at)=>cityEntryAllowed(worldId,id,at)}),[r.location_id,"center"]);
});
test("rain adapts only ordinary optional outings and never overrides commitments",()=>{
 const r={locationId:"park",activity:"Свободное время"},args={worldId,actorId:"a",cityMs:wet};
 const selected=applyCityConditionsRoutine(r,args);
 assert.ok(["cafe","mall","restaurant"].includes(selected.locationId));
 assert.equal(selected.cityConditionReason,"rain");
 assert.deepEqual(applyCityConditionsRoutine(r,args),selected);
 for(const x of [{...r,meetingId:"m"},{...r,needKind:"rest"},{...r,lifePlanId:"p"},{...r,initiativeChoice:"park"},{...r,activity:"Рабочие дела"}]){
  assert.equal(applyCityConditionsRoutine(x,args),x);
 }
 assert.equal(applyCityConditionsRoutine(r,{...args,registered:true}),r);
});
test("crowding counts only fresh public observations, not journeys, stale positions or private presence",()=>{
 const characters=["a","b","c","d","e","f"].map(id=>({id,name:"Житель "+id,age:30}));
 const fresh={public_location_id:"cafe",public_location_at:new Date(t).toISOString()};
 const world={per_character:{a:fresh,b:fresh,c:fresh,d:{...fresh,private_zone_id:"private"},e:{...fresh,living_world_trip_id:"trip"},f:{...fresh,public_location_at:new Date(t-H).toISOString()}}};
 assert.deepEqual(readObservedCrowding({world,characters,realMs:t}),[{location_id:"cafe",observed_residents:3,level:"moderate"}]);
 assert.deepEqual(readObservedCrowding({world,characters,realMs:t+H}),[]);
});
