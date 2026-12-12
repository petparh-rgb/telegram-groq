import test from "node:test";
import assert from "node:assert/strict";
import {createCityClock,skipCityClock} from "../src/city-clock.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {advancePublicInvitations} from "../src/living-world/public-invitations-bridge.js";
import {formatPublicAppointmentMemory} from "../src/living-world/public-appointment-lifecycle.js";
import {advanceCityOperationalWindow,CITY_OPERATION_STEP_MS as step} from "../src/living-world/operational-window.js";
const H=3600000,worldId="isolated-operational-test";
const start=Date.parse("2026-12-11T13:00:00Z");
const iso=t=>new Date(t).toISOString();
const roster=[{id:"r1",name:"Влад",age:33},{id:"r2",name:"Мэр",age:42},{id:"r3",name:"Марк",age:31}]
 .map(c=>({...c,cityAddresses:cityResidentAddresses(worldId,c)}));
function seed(){
 const person={location:"Центр",public_location_id:"center",public_location_at:iso(start),
  living_world_last_public_position:{locationId:"center",observedAt:iso(start)}};
 for(let at=start+3*H;at<start+12*H;at+=H/2){
  const result=advancePublicInvitations({now:new Date(start),characters:roster,proposals:[{
    host_id:"r1",guest_id:"r2",location_id:"cafe",activity:"coffee",starts_at:iso(at),ends_at:iso(at+H)
  }]});
  if(result.ledger.items[0]?.status==="pending")return {
    city_clock:createCityClock(start),per_character:{r1:{...person},r2:{...person},r3:{location:"Дом"}},
    living_world_public_invitations:result.ledger,public_group_plans:result.plans};
 }
 assert.fail("test fixture could not construct invitations");
}
const run=(world,fromCityMs,toCityMs,extra={})=>advanceCityOperationalWindow({
 worldId,world,roster,fromCityMs,toCityMs,lastSimulatedAt:iso(start),expandedZones:true,...extra});
test("regular and chunked 72-hour windows have identical results and participant-only memory",()=>{
 const initial=seed(),snapshot=structuredClone(initial),end=start+72*H;
 let regular=initial,chunked=initial,dailyMem;
 for(let t=start;t<end;t+=step){
  const r=run(regular,t,t+step);
  assert.equal(r.steps,1);
  regular=r.world;
  if(t+step===start+24*H)dailyMem=formatPublicAppointmentMemory({world:regular,worldId,actorId:"r1",characters:roster,realMs:start+6*H,cityMs:start+24*H});
 }
 for(let t=start;t<end;t+=12*H)chunked=run(chunked,t,t+12*H).world;
 assert.deepEqual(initial,snapshot);
 assert.deepEqual(regular,chunked);
 assert.ok(regular.living_world_execution.arrivals>0);
 assert.equal(regular.living_world_public_appointment_outcomes.items.length,1);
 assert.equal(regular.living_world_public_appointment_outcomes.items[0].status,"met");
 assert.match(dailyMem,/совместное присутствие.*подтверждено/u);
 assert.equal(formatPublicAppointmentMemory({world:chunked,worldId,actorId:"r3",characters:roster,realMs:start+18*H,cityMs:end}),"");
});
test("a gated skip or pause cannot be promoted into observed attendance",()=>{
 const world=seed();
 const skipped={...world,city_clock:skipCityClock(world.city_clock,start,12,0)};
 for(const blocked of [skipped,{...world,city_clock:{...world.city_clock,paused:true}},{...world,pending_incoming_call:{}}]){
  const result=run(blocked,start,start+12*H);
  assert.equal(result.world,blocked);
  assert.equal(result.steps,0);
 }
 assert.equal(run(world,start,start+13*H).world,world);
 assert.equal(run(world,start,start+1).world,world);
});

test("the saved skip uses chronological steps but records observations only when committed",async()=>{
 const {advanceSkippedCityMovement}=await import("../src/living-world/clock-movement-replay.js");
 const {projectWorldLocation,readLastKnownPublicPosition}=await import("../src/city-world-location.js");
 const {readConfirmedPlanPresence}=await import("../src/living-world/live-activity.js");
 const initial=seed(),snapshot=structuredClone(initial);
 const request=start+3*60_000,commit=request+10_000;
 const clock=skipCityClock(initial.city_clock,request,6,0);
 const skipped={...initial,city_clock:clock};
 const args={world:skipped,worldId,roster,lastSimulatedAt:iso(start),realMs:commit,expandedZones:true,privateEgress:true};
 const result=advanceSkippedCityMovement(args);
 assert.equal(result.changed,true);
 assert.equal(result.steps,72);
 assert.deepEqual(initial,snapshot);
 assert.equal(result.world.city_clock_operational_revision,clock.revision);
 assert.equal(result.world.city_clock_processed_revision,undefined,"narrative cursor must not be changed");
 assert.equal(result.world.living_world_public_appointment_outcomes.items.length,1);
 assert.equal(result.world.living_world_public_appointment_outcomes.items[0].status,"met");
 const now=clock.cityAnchorMs;
 const memory=formatPublicAppointmentMemory({world:result.world,worldId,actorId:"r1",characters:roster,realMs:commit,cityMs:now});
 assert.match(memory,/совместное присутствие.*подтверждено/u);
 assert.equal(formatPublicAppointmentMemory({world:result.world,worldId,actorId:"r3",characters:roster,realMs:commit,cityMs:now}),"");
 for(const e of [...result.world.living_world_execution.journal,...result.world.living_world_presence.events]){
  assert.equal(e.recordedAt,iso(commit));
  assert.equal(e.replayed,true);
  assert.ok(e.cityMs<=now);
 }
 for(const p of roster){
  assert.equal(projectWorldLocation({world_state:result.world},p.id,new Date(commit)),null);
  const position=readLastKnownPublicPosition(result.world.per_character[p.id],new Date(commit));
  assert.ok(position,"the route can continue from its verified durable origin");
 }
 assert.equal(readConfirmedPlanPresence({world:result.world,worldId,plans:[initial.living_world_public_invitations.items[0].plan],realMs:commit-1,cityMs:now}).length,0);
 assert.equal(advanceSkippedCityMovement({...args,world:result.world}).changed,false);
});

test("old-format clocks and an active call cannot apply a historical pass",async()=>{
 const {advanceSkippedCityMovement}=await import("../src/living-world/clock-movement-replay.js");
 const initial=seed(),clock=skipCityClock(initial.city_clock,start,3,0);
 const {skippedFromCityMs,...legacy}=clock;
 const args={worldId,roster,lastSimulatedAt:iso(start),realMs:start,expandedZones:true};
 for(const world of [{...initial,city_clock:legacy},{...initial,city_clock:clock,pending_incoming_call:{}}]){
  assert.equal(advanceSkippedCityMovement({...args,world}).world,world);
 }
});

test("historical replay positions remain usable as route anchors but not current presence",async()=>{
 const {projectWorldLocation,readResidentMovementAnchor,mergeResidentPublicPosition}=await import("../src/city-world-location.js");
 const past={location:"Кафе",public_location_id:"cafe",public_location_at:iso(start),
  living_world_historical_public_at:iso(start),living_world_last_public_position:{locationId:"cafe",observedAt:iso(start)}};
 const frame={per_character:{r1:past}};
 assert.equal(projectWorldLocation({world_state:frame},"r1",new Date(start)),null);
 assert.deepEqual(readResidentMovementAnchor(frame,"r1",new Date(start)),{locationId:"cafe",observedAt:iso(start)});
 const same={...past,...mergeResidentPublicPosition(past,{position_unchanged:true},iso(start+5_000))};
 assert.equal(projectWorldLocation({world_state:{per_character:{r1:same}}},"r1",new Date(start+5_000)),null);
 const seen={...past,...mergeResidentPublicPosition(past,{public_location_id:"park"},iso(start+5_000))};
 assert.equal(projectWorldLocation({world_state:{per_character:{r1:seen}}},"r1",new Date(start+5_000)).locationId,"park");
});

test("six persisted jumps process all 72 hours without repeating the meeting",async()=>{
 const {advanceSkippedCityMovement}=await import("../src/living-world/clock-movement-replay.js");
 let world=seed();
 for(let i=0;i<6;i++){
  const real=start+i*1000;
  world={...world,city_clock:skipCityClock(world.city_clock,real,12,i)};
  const result=advanceSkippedCityMovement({world,worldId,roster,realMs:real,lastSimulatedAt:iso(start),expandedZones:true});
  assert.equal(result.steps,144);
  world=result.world;
 }
 const outcomes=world.living_world_public_appointment_outcomes.items;
 assert.equal(outcomes.length,1);
 assert.equal(outcomes[0].status,"met");
 assert.equal(world.living_world_presence.events.filter(e=>e.type==="public_co_presence").length,1);
 assert.ok(world.living_world_execution.arrivals>0);
 assert.equal(world.city_clock_operational_revision,6);
 assert.ok(world.living_world_execution.journal.every(e=>Date.parse(e.recordedAt)<=start+5000));
});

test("pause and speed changes preserve a previously accepted replay window",async()=>{
 const {setCityClockPaused,setCityClockRate,cityTimeAt}=await import("../src/city-clock.js");
 const {advanceSkippedCityMovement}=await import("../src/living-world/clock-movement-replay.js");
 const initial=seed(),jump=skipCityClock(initial.city_clock,start,6,0);
 const frozen=setCityClockPaused(jump,start+1200,true);
 const rate=setCityClockRate(frozen,start+2400,12);
 const resumed=setCityClockPaused(rate,start+6000,false);
 const realMs=start+8000;
 const run=city_clock=>advanceSkippedCityMovement({world:{...initial,city_clock},worldId,roster,lastSimulatedAt:iso(start),
  realMs,expandedZones:true,privateEgress:true});
 const baseline=run(jump),after=run(resumed);
 assert.equal(run(frozen).changed,false);
 assert.equal(after.steps,72);
 assert.deepEqual(after.world.living_world_presence,baseline.world.living_world_presence);
 assert.equal(after.world.city_clock.rate,12);
 assert.equal(cityTimeAt(after.world.city_clock,realMs).getTime(),jump.cityAnchorMs+1200*4+2000*12);
});
