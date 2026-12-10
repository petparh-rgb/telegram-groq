import test from "node:test";
import assert from "node:assert/strict";
import {advanceLifePlans,readLifePlanHints} from "../src/living-world/resident-life-plans.js";
const now=Date.parse("2026-12-07T10:00:00Z"),day=86400000;
const characters=[{id:"a",name:"Анна",age:30},{id:"b",name:"Иван",age:32},{id:"max",name:"Макс",age:35}];
const args={characters,worldId:"w",cityMs:now};
test("long term plans persist across empty responses and reject replacement, duplicate and occupied proposals",()=>{
 const initial=advanceLifePlans({...args,proposals:[{actor_id:"a",kind:"learning",duration_days:7},{actor_id:"b",kind:"leisure",duration_days:1},{actor_id:"max",kind:"routine",duration_days:7}]});
 assert.equal(initial.items.length,1);assert.equal(initial.items[0].step,0);
 assert.equal(readLifePlanHints({...args,previous:initial})[0].next_step,"choose_topic");
 const later={...args,cityMs:now+day,previous:initial};
 assert.deepEqual(advanceLifePlans(later),initial);
 assert.deepEqual(advanceLifePlans({...later,proposals:[{actor_id:"a",kind:"errands",duration_days:7}]}),initial);
 assert.deepEqual(readLifePlanHints({...later,occupiedIds:["a"]}),[]);
 assert.deepEqual(advanceLifePlans({...args,previous:initial,cityMs:now-1}),initial);
});
test("progress needs a new exact saved individual event and never repeats or jumps steps",()=>{
 const initial=advanceLifePlans({...args,proposals:[{actor_id:"a",kind:"learning",duration_days:7}]});
 const event={world_id:"w",event_type:"offscreen",event_key:"worldlife:w:s:checkpoint:event:0",description:"Выбрала тему для изучения",participant_ids:["a"],known_by:["a"],occurred_at:new Date(now+day).toISOString()};
 const progress=[{actor_id:"a",plan_id:initial.items[0].id,step:"choose_topic",event_description:event.description}];
 const input={...args,previous:initial,cityMs:now+day,progress,savedRows:[event],runKey:"worldlife:w:s:checkpoint",realStart:now,realEnd:now+day};
 const result=advanceLifePlans(input);
 assert.equal(result.items[0].step,1);assert.equal(initial.items[0].step,0);
 assert.equal(readLifePlanHints({...args,cityMs:now+day,previous:result})[0].next_step,"practice");
 for(const patch of [{savedRows:[]},{savedRows:[{...event,known_by:["a","b"]}]},{occupiedIds:["a"]},{progress:[{...progress[0],step:"review_progress"}]}])assert.deepEqual(advanceLifePlans({...input,...patch}),initial);
 assert.deepEqual(advanceLifePlans({...input,previous:result}),result);
 assert.deepEqual(readLifePlanHints({...args,cityMs:now+8*day,previous:result}),[]);
});

import {advanceNamedLifePlans,formatOwnLifePlanContext,readLifePlanFreeTimeVisit} from "../src/living-world/resident-life-plans.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";

const sofia="a68131a1-65b5-4fcc-a948-6ac7bc136c70";
const alina="5cd10d42-9b81-401b-91f1-ac6c96bdaf64";
const roman="b8b7189f-29d0-4f06-8a43-d91912128f5f";
const residents=[{id:sofia,name:"София",age:30},{id:alina,name:"Алина",age:29},{id:roman,name:"Роман",age:32}];
const m=60000, at=t=>new Date(t).toISOString();
const namedArgs={worldId:"w",characters:residents,realMs:now,cityMs:now};
const byActor=(ledger,id)=>ledger.items.find(p=>p.actorId===id&&p.kind.includes("_"));
function step(world,cityMs){return advanceNamedLifePlans({...namedArgs,world,cityMs,realMs:cityMs});}
const arrive=(actor,loc,atMs,rev=10)=>({worldId:"w",actorId:actor,id:"lw-"+rev,revision:rev,tripId:"lw-1",type:"arrive",
 locationId:loc,cityMs:atMs,recordedAt:at(atMs),knownBy:[actor]});
const together=(atMs,hex="a")=>({worldId:"w",id:"presence-"+hex.repeat(32),type:"public_co_presence",locationId:"cafewindow",
 cityMs:atMs,recordedAt:at(atMs),participantIds:[sofia,alina],knownBy:[sofia,alina]});

test("personal projects seed without an AI response, preserve older intentions and are observer-only",()=>{
 const generic=advanceLifePlans({...namedArgs,proposals:[{actor_id:alina,kind:"learning",duration_days:7}]});
 const previous={living_world_resident_life_plans:generic};
 const seeded=step(previous,now);
 assert.equal(seeded.items.length,4);
 assert.equal(byActor(seeded,sofia).kind,"trip_with_alina");
 assert.equal(byActor(seeded,alina).kind,"studio_search");
 assert.equal(byActor(seeded,roman).kind,"tournament_training");
 const world={...previous,living_world_resident_life_plans:seeded};
 assert.strictEqual(step(world,now+5*m),seeded);
 assert.match(formatOwnLifePlanContext({world,worldId:"w",actorId:alina,cityMs:now}),/помещение для студии.*только намерение/u);
 const romanPrompt=formatOwnLifePlanContext({world,worldId:"w",actorId:roman,cityMs:now});
 assert.match(romanPrompt,/соревнованиям/u);
 assert.doesNotMatch(romanPrompt,/Алиной|Подобрать помещение/u);
 assert.equal(formatOwnLifePlanContext({world,worldId:"other",actorId:sofia,cityMs:now}),"");
 assert.equal(formatOwnLifePlanContext({world,worldId:"w",actorId:"max",cityMs:now}),"");
 assert.equal(advanceNamedLifePlans({...namedArgs,world:{},occupiedIds:[alina]}).items.length,1);
});

test("appointments, invented progress, wrong knowledge and repeat visits do not advance a project",()=>{
 const seeded=step({},now), world={living_world_resident_life_plans:seeded};
 const later=now+day, exact=arrive(roman,"gymweights",later);
 assert.strictEqual(step({...world,public_group_plans:[{participant_ids:[sofia,alina],location_id:"cafe"}]},later),seeded);
 const proof={...exact,knownBy:[roman,"max"]};
 assert.strictEqual(step({...world,living_world_execution:{journal:[proof]}},later),seeded);
 const romanPlan=byActor(seeded,roman);
 assert.deepEqual(advanceLifePlans({...namedArgs,cityMs:later,previous:seeded,progress:[{
   actor_id:roman,plan_id:romanPlan.id,step:"training_visit",event_description:"Подготовился к соревнованиям"
 }],savedRows:[]}),seeded);
 const first=step({...world,living_world_execution:{journal:[exact]}},later);
 assert.equal(byActor(first,roman).step,1);
 const firstWorld={...world,living_world_resident_life_plans:first};
 assert.strictEqual(step({...firstWorld,living_world_execution:{journal:[exact,arrive(roman,"gymweights",later+m,11)]}},later+2*m),first);
 const second=step({...firstWorld,living_world_execution:{journal:[arrive(roman,"gymweights",later+day,12)]}},later+day);
 assert.equal(byActor(second,roman).step,2);
 assert.match(formatOwnLifePlanContext({world:{...world,living_world_resident_life_plans:second},worldId:"w",actorId:roman,cityMs:later+day}),/конкретные действия там не подтверждены/u);
});

test("Sofia's trip project advances from actually meeting Alina, not the date alone",()=>{
 const seeded=step({},now), base={living_world_resident_life_plans:seeded}, one=now+day;
 const met=step({...base,living_world_presence:{events:[together(one)]}},one);
 const world={living_world_resident_life_plans:met};
 assert.equal(byActor(met,sofia).step,1);
 assert.equal(readLifePlanFreeTimeVisit({world,worldId:"w",actorId:sofia,cityMs:one}),null);
 assert.equal(readLifePlanFreeTimeVisit({world,worldId:"w",actorId:sofia,cityMs:one+day}).locationId,"mallshops");
 const second=step({...world,living_world_execution:{journal:[arrive(sofia,"mallshops",one+day)]}},one+day);
 const final=step({living_world_resident_life_plans:second,living_world_presence:{events:[together(one+2*day,"b")]}},one+2*day);
 assert.equal(byActor(final,sofia).step,3);
 assert.match(formatOwnLifePlanContext({world:{living_world_resident_life_plans:final},worldId:"w",actorId:sofia,cityMs:one+2*day}),/тема разговора не подтверждена.*Итог самого дела не подтверждён/u);
});

test("a named goal sends a free Alina along a real timed route and only arrival advances it",()=>{
 const t=Date.parse("2026-12-07T17:10:00Z");
 const seeded=step({},t-60*m);
 const world={living_world_resident_life_plans:seeded,per_character:{[alina]:{
  public_location_id:"mall",public_location_at:at(t-2*m)}}};
 const config={worldId:"w",world,roster:[residents[1]],expandedZones:true,cityMs:t,realMs:t,lastSimulatedAt:at(t-10*m)};
 const going=advanceLivePublicMovement(config);
 assert.equal(going.departures,1);
 assert.equal(going.world.living_world_execution.journeys[alina].toId,"mallshops");
 assert.strictEqual(step(going.world,t),seeded);
 const arrival=advanceLivePublicMovement({...config,world:going.world,cityMs:t+5*m,realMs:t+5*m,allowDepart:false});
 assert.equal(arrival.arrivals,1);
 assert.equal(byActor(step(arrival.world,t+5*m),alina).step,1);
});

test("Alina recalls Max's concrete archived help, not a promise or somebody else's account",()=>{
 const world={living_world_resident_life_plans:step({},now)};
 const fact={world_id:"w",source_story_id:"s1",event_key:"story_fact:s1:test",occurred_at:at(now+m),
   participant_ids:[alina],known_by:[alina],description:"Макс прислал адрес помещения для студии."};
 const input={world,worldId:"w",actorId:alina,cityMs:now+2*m,realMs:now+2*m};
 const prompt=rows=>formatOwnLifePlanContext({...input,confirmedStoryFacts:rows});
 assert.match(prompt([fact]),/Макс помог найти вариант помещения/u);
 for(const invalid of [
  {...fact,description:"Макс пообещал прислать адрес помещения для студии."},
  {...fact,description:"Макс прислал адрес не для студии."},
  {...fact,known_by:[sofia]}, {...fact,world_id:"other"},
  {...fact,event_key:"unverified"}, {...fact,occurred_at:at(now+5*m)}
 ]) assert.doesNotMatch(prompt([invalid]),/Макс помог найти вариант помещения/u);
});
