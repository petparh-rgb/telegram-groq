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
