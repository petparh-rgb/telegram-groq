import test from "node:test";
import assert from "node:assert/strict";
import {advanceCausalThreads,readCausalThreadHints} from "../src/living-world/causal-threads.js";
const H=3600000,DAY=24*H,t=Date.parse("2026-12-07T17:10:00Z");
const characters=[{id:"a",name:"Алина",age:26},{id:"b",name:"София",age:27},{id:"d",name:"Макс",age:30}];
const base={worldId:"w",characters,cityMs:t,realMs:t,realStart:t-DAY,runKey:"worldlife:w:s:checkpoint"};
const p={participant_ids:["a","b"],kind:"project",duration_days:7,followup_hours:24,event_description:"Алина и София начали готовить выставку"};
function event(description,at=t,n=0){
 return {world_id:"w",event_type:"offscreen",event_key:base.runKey+":event:"+n,description,participant_ids:["a","b"],known_by:["a","b"],occurred_at:new Date(at).toISOString()};
}
const e=event(p.event_description),args={...base,proposals:[p],savedRows:[e]};
test("new causal thread requires exact scoped saved event and is never duplicated",()=>{
 const s=advanceCausalThreads(args);
 assert.equal(s.items.length,1);assert.equal(s.items[0].status,"open");
 assert.equal(readCausalThreadHints({...base,previous:s})[0].eligible,false);
 for(const patch of [{savedRows:[]},{savedRows:[e,e]},{savedRows:[{...e,known_by:["a","b","d"]}]},{savedRows:[{...e,world_id:"other"}]},{occupiedIds:["a"]},{proposals:[{...p,participant_ids:["a","d"]}]}]){
  assert.equal(advanceCausalThreads({...args,...patch}).items.length,0);
 }
 assert.deepEqual(advanceCausalThreads({...args,previous:s}),s);
});
test("delayed follow-up links to prior event, requires new evidence and permits a setback",()=>{
 const s=advanceCausalThreads(args),thread=s.items[0],later=t+DAY;
 const u={thread_id:thread.id,parent_event_key:e.event_key,participant_ids:["a","b"],kind:"setback",followup_hours:24,event_description:"Помещение для выставки оказалось занято"};
 const n={...base,previous:s,cityMs:later,realMs:later,realStart:t,updates:[u],savedRows:[event(u.event_description,later,1)]};
 assert.equal(readCausalThreadHints({...n})[0].eligible,true);
 assert.deepEqual(advanceCausalThreads({...n,cityMs:t+H}),s);
 assert.deepEqual(advanceCausalThreads({...n,savedRows:[]}),s);
 assert.deepEqual(advanceCausalThreads({...n,updates:[{...u,parent_event_key:"wrong"}]}),s);
 assert.deepEqual(advanceCausalThreads({...n,occupiedIds:["b"]}),s);
 const next=advanceCausalThreads(n);
 assert.equal(next.items[0].steps.length,2);
 assert.equal(next.items[0].steps[1].parentEventKey,e.event_key);
 assert.equal(next.items[0].nextAt,later+DAY);
 assert.deepEqual(advanceCausalThreads({...n,previous:next}),next);
});
test("elapsed time cannot resolve a thread; resolution needs explicit new event",()=>{
 const s=advanceCausalThreads(args),later=t+DAY;
 const expired=advanceCausalThreads({...base,previous:s,cityMs:t+7*DAY,realMs:t+7*DAY});
 assert.equal(expired.items[0].status,"expired");assert.equal(expired.items[0].steps.length,1);
 const u={thread_id:s.items[0].id,parent_event_key:e.event_key,participant_ids:["a","b"],kind:"resolve",event_description:"Обе закончили подготовку выставки"};
 const n={...base,previous:s,cityMs:later,realMs:later,realStart:t,updates:[u],savedRows:[event(u.event_description,later,1)]};
 const next=advanceCausalThreads(n);
 assert.equal(next.items[0].status,"resolved");assert.equal(readCausalThreadHints({...n,previous:next})[0].eligible,false);
 assert.deepEqual(advanceCausalThreads({...n,previous:next}),next);
 assert.deepEqual(readCausalThreadHints({...n,previous:next,occupiedIds:["b"]}),[]);
});
