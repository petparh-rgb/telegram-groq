import test from "node:test";
import assert from "node:assert/strict";
import {buildLivePlanningCheckpoint,readLivePlanningSummary} from "../src/living-world/live-planning.js";
import {createCityClock,skipCityClock} from "../src/city-clock.js";
const t=Date.parse("2026-12-07T12:00:00Z");
const iso=new Date(t).toISOString();
const profile=(id,name="Алина")=>({id,name,age:26,goals:"private text must never be copied",secrets:"private notes"});
const seed=()=>({worldId:"w",cityMs:t,realMs:t,roster:[profile("a"),profile("b","Виктория"),profile("c"),profile("d"),profile("e"),profile("f","Макс")],occupiedIds:["d"],
 world:{per_character:{a:{public_location_id:"cafe",public_location_at:iso,private_notes:"private"},b:{public_location_id:"office",public_location_at:iso},c:{public_location_id:"cafe",public_location_at:new Date(t-3*3600000).toISOString()},d:{public_location_id:"cafe",public_location_at:iso},e:{public_location_id:"home",public_location_at:iso}}}});
test("existing public observations generate validated plans; occupied, stale and private locations never become public positions",()=>{
 const input=seed(),before=JSON.stringify(input),r=buildLivePlanningCheckpoint(input);
 assert.equal(r.mode,"planning");assert.equal(r.residents,5);assert.equal(r.observed,2);assert.equal(r.planned,1);assert.equal(r.atDestination,1);
 assert.equal(r.plans.find(p=>p.actorId==="a").nextId,"center");assert.equal(r.plans.find(p=>p.actorId==="a").destinationId,"office");
 assert.equal(r.plans.find(p=>p.actorId==="c").status,"unknown_position");
 assert.equal(r.plans.find(p=>p.actorId==="d").status,"occupied");
 assert.equal(r.plans.find(p=>p.actorId==="e").status,"unknown_position");
 assert.equal(JSON.stringify(input),before);assert.doesNotMatch(JSON.stringify(r),/private text|private notes|private_notes/);
});
test("disabled or pending clock prevents a planning checkpoint",()=>{
 const input=seed();assert.equal(buildLivePlanningCheckpoint({...input,enabled:false}).mode,"disabled");
 const clock=skipCityClock(createCityClock(t),t,3,0);
 assert.equal(buildLivePlanningCheckpoint({...input,world:{...input.world,city_clock:clock,city_clock_processed_revision:0}}).mode,"paused");
});
test("summary is tied to exact world, checkpoint, clock revision and real freshness",()=>{
 const input=seed(),r=buildLivePlanningCheckpoint(input),scope={worldId:"w",lastSimulatedAt:iso,cityClock:null,realMs:t};
 assert.deepEqual(readLivePlanningSummary(r,scope),{sourceCheckpointAt:iso,residents:5,observed:2,planned:1,atDestination:1});
 assert.equal(readLivePlanningSummary(r,{...scope,worldId:"other"}),null);
 assert.equal(readLivePlanningSummary(r,{...scope,lastSimulatedAt:new Date(t+1000).toISOString()}),null);
 assert.equal(readLivePlanningSummary(r,{...scope,realMs:t+3*3600000}),null);
 assert.equal(readLivePlanningSummary(r,{...scope,cityClock:createCityClock(t)}),null);
 assert.equal(readLivePlanningSummary(r,{...scope,enabled:false}),null);
});
test("malformed count projection does not leak route details",()=>{
 const r=buildLivePlanningCheckpoint(seed()),scope={worldId:"w",lastSimulatedAt:iso,cityClock:null,realMs:t};
 assert.equal(readLivePlanningSummary({...r,planned:999},scope),null);
 assert.equal(Object.hasOwn(readLivePlanningSummary(r,scope),"plans"),false);
});
test("no observed positions yields no invented movement even when the roster has schedules",()=>{
 const input=seed(),r=buildLivePlanningCheckpoint({...input,world:{per_character:{}}});
 assert.equal(r.observed,0);assert.equal(r.planned,0);
});
