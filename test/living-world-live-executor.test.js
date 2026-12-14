import test from "node:test";
import assert from "node:assert/strict";
import {advanceLivePublicMovement,readLiveExecutionSummary,isLiveResidentInTransit} from "../src/living-world/live-executor.js";
import {createCityClock,skipCityClock} from "../src/city-clock.js";
const t=Date.parse("2026-12-07T12:00:00Z"),m=60000,iso=new Date(t).toISOString();
const profile=(id,name="Алина")=>({id,name,age:26});
const seed=()=>({worldId:"w",cityMs:t,realMs:t,lastSimulatedAt:iso,roster:[profile("a"),profile("b","Виктория"),profile("c"),profile("d","Макс")],
 world:{per_character:{a:{public_location_id:"cafe",public_location_at:iso,private_notes:"untouched"},b:{public_location_id:"office",public_location_at:iso},c:{public_location_id:"home",public_location_at:iso},d:{public_location_id:"cafe",public_location_at:iso}},unrelated:{x:1}}});
test("real public movement departs now and arrives only after elapsed city time",()=>{
 const input=seed(),before=JSON.stringify(input),d=advanceLivePublicMovement(input);
 assert.equal(d.departures,1);assert.equal(d.world.per_character.a.public_location_id,null);assert.equal(d.world.per_character.a.location,"В пути");assert.equal(JSON.stringify(input),before);
 assert.equal(d.world.per_character.a.private_notes,"untouched");
 const early=advanceLivePublicMovement({...input,world:d.world,cityMs:t+4*m,realMs:t+m});
 assert.equal(early.changed,false);
 const a=advanceLivePublicMovement({...input,world:JSON.parse(JSON.stringify(d.world)),cityMs:t+5*m,realMs:t+2*m});
 assert.equal(a.arrivals,1);assert.equal(a.world.per_character.a.public_location_id,"center");
 assert.equal(a.world.per_character.a.public_movement.fromId,"cafe");assert.equal(a.world.per_character.a.public_movement.toId,"center");
 assert.equal(a.world.living_world_execution.journal.length,2);
 assert.deepEqual(readLiveExecutionSummary(a.world),{departures:1,arrivals:1,cancellations:0,inTransit:0,lastCommittedAt:new Date(t+2*m).toISOString()});
 assert.equal(a.world.unrelated.x,1);
});
test("no duplicate dispatch while journey exists and no new departure when prohibited",()=>{
 const input=seed(),d=advanceLivePublicMovement(input);
 assert.equal(advanceLivePublicMovement({...input,world:d.world}).changed,false);
 assert.equal(advanceLivePublicMovement({...input,allowDepart:false}).changed,false);
});
test("new legacy checkpoint cancels old journey rather than inventing arrival",()=>{
 const input=seed(),d=advanceLivePublicMovement(input),a=advanceLivePublicMovement({...input,world:d.world,cityMs:t+10*m,realMs:t+10*m,lastSimulatedAt:new Date(t+5*m).toISOString()});
 assert.equal(a.cancellations,1);assert.equal(a.arrivals,0);assert.equal(a.world.per_character.a.public_location_id,null);
});
test("authoritative replacement location is not overwritten by cancellation",()=>{
 const input=seed(),d=advanceLivePublicMovement(input),p=d.world.per_character.a;
 delete p.living_world_trip_id;p.public_location_id="park";p.public_location_at=new Date(t+m).toISOString();
 const a=advanceLivePublicMovement({...input,world:d.world,cityMs:t+10*m,realMs:t+10*m});
 assert.equal(a.cancellations,1);assert.equal(a.world.per_character.a.public_location_id,"park");
});
test("disabled, clock pending, stale observations and pending calls never dispatch",()=>{
 const input=seed();
 assert.equal(advanceLivePublicMovement({...input,enabled:false}).changed,false);
 assert.equal(advanceLivePublicMovement({...input,world:{...input.world,pending_incoming_call:{}}}).changed,false);
 const clock=skipCityClock(createCityClock(t),t,3,0);
 assert.equal(advanceLivePublicMovement({...input,world:{...input.world,city_clock:clock,city_clock_processed_revision:0}}).changed,false);
 assert.equal(advanceLivePublicMovement({...input,cityMs:t+3*3600000,realMs:t+3*3600000}).changed,false);
});
test("only six residents dispatched and journals use individual actor scope",()=>{
 const input=seed(),roster=Array.from({length:10},(_,i)=>profile("p"+i)),per_character=Object.fromEntries(roster.map(p=>[p.id,{public_location_id:"cafe",public_location_at:iso}]));
 const d=advanceLivePublicMovement({...input,roster,world:{per_character}});
 assert.equal(d.departures,6);assert.equal(Object.keys(d.world.living_world_execution.journeys).length,6);
 assert.ok(d.world.living_world_execution.journal.every(e=>e.knownBy.length===1&&e.knownBy[0]===e.actorId));
});

test("a trip marker blocks inferred presence only while the matching journey exists",()=>{
 const input=seed(),d=advanceLivePublicMovement(input);
 assert.equal(isLiveResidentInTransit(d.world,"a"),true);assert.equal(isLiveResidentInTransit(d.world,"b"),false);
 const a=advanceLivePublicMovement({...input,world:d.world,cityMs:t+5*m,realMs:t+2*m});
 assert.equal(isLiveResidentInTransit(a.world,"a"),false);
 const changed={...d.world,per_character:{...d.world.per_character,a:{public_location_id:"park"}}};
 assert.equal(isLiveResidentInTransit(changed,"a"),false);assert.equal(readLiveExecutionSummary(changed).inTransit,0);
});

test("scoped executor moves only explicitly released actors and leaves other journeys untouched",()=>{
 const input=seed();input.world.per_character.b.public_location_id="cafe";
 const d=advanceLivePublicMovement({...input,allowedActorIds:["a"]});
 assert.equal(d.departures,1);assert.deepEqual(d.world.per_character.b,input.world.per_character.b);
 const ignored=advanceLivePublicMovement({...input,world:d.world,allowedActorIds:["b"],allowDepart:false,cityMs:t+5*m,realMs:t+2*m});
 assert.equal(ignored.changed,false);assert.deepEqual(ignored.world,d.world);
 const arrived=advanceLivePublicMovement({...input,world:d.world,allowedActorIds:["a"],cityMs:t+5*m,realMs:t+2*m});
 assert.equal(arrived.arrivals,1);assert.deepEqual(arrived.world.per_character.b,input.world.per_character.b);
 for(const ids of [[],["a","a"],["bad id"],"a"])assert.equal(advanceLivePublicMovement({...input,allowedActorIds:ids}).changed,false);
});

test("scoped dispatch does not starve behind an unrelated pending journey or exceed global limit",()=>{
 const input=seed();input.world.per_character.b.public_location_id="cafe";
 const first=advanceLivePublicMovement({...input,allowedActorIds:["a"],participationStoryId:"s"});
 const second=advanceLivePublicMovement({...input,world:first.world,allowedActorIds:["b"],participationStoryId:"s"});
 assert.equal(second.departures,1);
 assert.deepEqual(second.world.living_world_execution.journeys.a,first.world.living_world_execution.journeys.a);
 assert.equal(second.world.living_world_execution.journeys.b.participationStoryId,"s");
});

test("does not start a public route if the scheduled activity expires before estimated arrival",()=>{
 const input=seed();const close=Date.parse("2026-12-07T16:59:00Z");
 const person=profile("a");
 const world={per_character:{a:{public_location_id:"cafe",public_location_at:new Date(close).toISOString()}}};
 const result=advanceLivePublicMovement({...input,roster:[person],world,cityMs:close,realMs:close,lastSimulatedAt:new Date(close).toISOString()});
 assert.equal(result.departures,0);
 assert.equal(result.changed,false);
 assert.equal(world.per_character.a.public_location_id,"cafe");
});

test("a committed active public agreement guides movement even without a routine",()=>{
 const input=seed();const roster=[profile("a","Тест А"),profile("b","Тест Б")];
 const plan={participant_ids:["a","b"],location_id:"park",activity:"walk",starts_at:new Date(t-m).toISOString(),ends_at:new Date(t+60*m).toISOString()};
 const world={per_character:{a:{public_location_id:"cafe",public_location_at:iso},b:{public_location_id:"park",public_location_at:iso}},public_group_plans:[plan]};
 const result=advanceLivePublicMovement({...input,roster,world});
 assert.equal(result.departures,1);assert.equal(result.world.living_world_execution.journeys.a.fromId,"cafe");
 assert.equal(result.world.per_character.b.public_location_id,"park");
 assert.equal(result.world.living_world_execution.journeys.b,undefined);
 assert.equal(result.world.living_world_presence,undefined);
 const arrived=advanceLivePublicMovement({...input,roster,world:result.world,cityMs:t+5*m,realMs:t+2*m});
 assert.equal(arrived.arrivals,1);
 assert.equal(advanceLivePublicMovement({...input,roster,world:{...world,public_group_plans:[],living_world_public_invitations:{version:1,items:[{status:"pending",plan}]}}}).changed,false);
});
test("an agreement too close to its end does not dispatch a new route",()=>{
 const input=seed(),roster=[profile("a","Тест А"),profile("b","Тест Б")];
 const world={per_character:{a:{public_location_id:"cafe",public_location_at:iso},b:{public_location_id:"park",public_location_at:iso}},public_group_plans:[{participant_ids:["a","b"],location_id:"park",activity:"walk",starts_at:new Date(t-59*m).toISOString(),ends_at:new Date(t+m).toISOString()}]};
 assert.equal(advanceLivePublicMovement({...input,roster,world}).changed,false);
});

test("committed needs guide leisure movement but cannot replace work or an active agreement",()=>{
 const at=Date.parse("2026-12-07T17:10:00Z"),stamp=new Date(at).toISOString();
 const roster=[profile("a")],needs={version:1,updatedAt:at,rest:90,recreation:10,social:20};
 const world={per_character:{a:{public_location_id:"office",public_location_at:stamp}},living_world_resident_needs:{a:needs}};
 const input={...seed(),world,roster,cityMs:at,realMs:at,lastSimulatedAt:stamp};
 const result=advanceLivePublicMovement(input);
 assert.equal(result.departures,1);
 assert.equal(result.world.living_world_execution.journal[0].needKind,"rest");
 assert.deepEqual(result.world.living_world_resident_needs.a,needs);
 const work=advanceLivePublicMovement({...seed(),roster,world:{per_character:{a:{public_location_id:"cafe",public_location_at:iso}},living_world_resident_needs:{a:{...needs,updatedAt:t}}}});
 assert.equal(work.departures,1);assert.equal(work.world.living_world_execution.journal[0].needKind,undefined);
});

test("available residents can depart while another resident is still in transit", () => {
  const input = seed();
  input.world.per_character.b.public_location_id = "cafe";
  const first = advanceLivePublicMovement({ ...input, allowedActorIds: ["a"] });
  const second = advanceLivePublicMovement({ ...input, world: first.world, cityMs: t + m, realMs: t + m });
  assert.equal(second.departures, 1);
  assert.equal(second.arrivals, 0);
  assert.deepEqual(second.world.living_world_execution.journeys.a, first.world.living_world_execution.journeys.a);
  assert.equal(isLiveResidentInTransit(second.world, "b"), true);
});

test("a real in-flight public edge settles after its work window ends at ×12",()=>{
 const departure=Date.parse("2026-12-21T16:00:00Z");
 const real=Date.parse("2026-12-21T06:05:00Z");
 const city_clock={rate:12,revision:0,realAnchorMs:real,cityAnchorMs:departure};
 const person={id:"0129819b-5b1b-4509-bca6-8b4fc08f99ca",name:"Тестовый сотрудник",age:32,citySchedule:{profile_key:"audit-worker",schedule_days:[1],schedule_start:16,schedule_end:17,schedule_location:"officework",schedule_activity:"Рабочие дела"}};
 const roster=[person];
 const observedAt=new Date(real).toISOString();
 const world={city_clock,per_character:{[person.id]:{public_location_id:"cafe",public_location_at:observedAt}}};
 const args={worldId:"w",roster,expandedZones:true,privateEgress:true,lastSimulatedAt:observedAt};
 const started=advanceLivePublicMovement({...args,world,cityMs:departure,realMs:real});
 assert.equal(started.departures,1);
 const intended=started.world.living_world_execution.journeys[person.id].toId;
 const landed=advanceLivePublicMovement({...args,world:started.world,cityMs:departure+60*m,realMs:real+5*m});
 assert.equal(landed.cancellations,0);
 assert.equal(landed.arrivals,1);
 assert.equal(landed.world.per_character[person.id].public_location_id,intended);
 assert.equal(landed.world.living_world_presence,undefined);
});

test("a persisted cancellation can route again from an aged verified public anchor without claiming current presence",()=>{
 const input=seed(),d=advanceLivePublicMovement(input);
 const changed=new Date(t+5*m).toISOString();
 const cancelled=advanceLivePublicMovement({...input,world:d.world,cityMs:t+10*m,realMs:t+10*m,lastSimulatedAt:changed});
 assert.equal(cancelled.arrivals,0);
 assert.equal(cancelled.world.per_character.a.public_location_id,null);
 const future=t+7*24*3600000,checkpoint=new Date(future).toISOString();
 const next={...input,world:structuredClone(cancelled.world),cityMs:future,realMs:future,lastSimulatedAt:checkpoint};
 const recovered=advanceLivePublicMovement(next);
 assert.equal(recovered.departures,1);
 assert.equal(recovered.world.per_character.a.public_location_id,null,"recovery is not observation");
 assert.equal(recovered.world.living_world_execution.journeys.a.recoveredOrigin,true);
 assert.equal(recovered.world.living_world_execution.journal.at(-1).fromId,undefined,"do not project stale origin");
 const arrived=advanceLivePublicMovement({...next,world:recovered.world,realMs:future+m,cityMs:future+5*m});
 assert.equal(arrived.arrivals,1);
 assert.equal(arrived.world.per_character.a.public_location_id,"center");
 assert.equal(arrived.world.per_character.a.public_movement,null);
 for(const replacement of ["missing-proof","private-origin","later-private","future-proof","wrong-world"]){
  const w=structuredClone(cancelled.world),journal=w.living_world_execution.journal;
  if(replacement==="missing-proof")journal.shift();
  if(replacement==="private-origin")journal[0].restrictedOrigin=true;
  if(replacement==="later-private")w.per_character.a.private_zone_id="homehall";
  if(replacement==="future-proof")journal[0].recordedAt=new Date(future+1000).toISOString();
  if(replacement==="wrong-world")journal[0].worldId="other";
  assert.equal(advanceLivePublicMovement({...next,world:w}).departures,0,replacement);
 }
});

test("confirmed Sofia bank job survives route projection and sends her toward the bank",()=>{
 const id="a68131a1-65b5-4fcc-a948-6ac7bc136c70",at=Date.parse("2027-01-19T10:00:00Z");
 const stamp=new Date(at).toISOString();
 const world={per_character:{[id]:{public_location_id:"center",public_location_at:stamp}}};
 const roster=[{id,name:"София",age:27,cityBusinesses:[{id:"bank",role:"manager",locationId:"bank",since:at-86400000}]}];
 const input={worldId:"w",world,roster,cityMs:at,realMs:at,lastSimulatedAt:stamp,expandedZones:true};
 const depart=advanceLivePublicMovement(input);
 assert.equal(depart.departures,1);
 assert.equal(depart.world.living_world_execution.journeys[id].toId,"bank");
 assert.equal(depart.world.per_character[id].public_location_id,null);
 const arrive=advanceLivePublicMovement({...input,world:depart.world,cityMs:at+10*m,realMs:at+10*m});
 assert.equal(arrive.arrivals,1);
 assert.equal(arrive.world.per_character[id].public_location_id,"bank");
});
