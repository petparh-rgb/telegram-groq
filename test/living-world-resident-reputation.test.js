import test from "node:test";
import assert from "node:assert/strict";
import {advanceReputation,readReputationHints} from "../src/living-world/resident-reputation.js";
const DAY=86400000,t=Date.parse("2026-12-07T12:00:00Z");
const characters=[{id:"a",name:"Алина",age:26},{id:"b",name:"София",age:27},{id:"c",name:"Виктория",age:30},{id:"d",name:"Макс",age:30}];
const base={worldId:"w",characters,realMs:t,realStart:t-DAY,runKey:"worldlife:w:s:checkpoint"};
const p={observer_id:"a",subject_id:"b",kind:"helpful",event_description:"София помогла Алине"};
function event(description,ids,at=t,n=0){
 return {world_id:"w",event_type:"offscreen",event_key:base.runKey+":event:"+n,description,participant_ids:ids,known_by:ids,occurred_at:new Date(at).toISOString()};
}
const e=event(p.event_description,["a","b"]);
const args={...base,proposals:[p],savedRows:[e]};
test("firsthand opinion requires exact newly saved evidence and stays directional",()=>{
 const s=advanceReputation(args),h=readReputationHints({...base,previous:s});
 assert.equal(h.a.opinions[0].firsthand.helpful,1);assert.equal(h.b,undefined);assert.equal(h.c,undefined);
 for(const patch of [{savedRows:[]},{savedRows:[e,e]},{savedRows:[{...e,known_by:["a","b","c"]}]},{savedRows:[{...e,world_id:"other"}]},{occupiedIds:["a"]}]){
  assert.equal(advanceReputation({...args,...patch}).direct.length,0);
 }
 assert.deepEqual(advanceReputation({...args,previous:s}),s);
});
test("promises are not broken by overdue time alone; explicit resolution is unique",()=>{
 const proposal={...p,kind:"promise",due_days:2,event_description:"София обещала помочь через два дня"};
 const s=advanceReputation({...base,proposals:[proposal],savedRows:[event(proposal.event_description,["a","b"])]});
 const promise_id=s.direct[0].promiseId;
 const later=t+3*DAY,late={...base,previous:s,realMs:later,realStart:t};
 assert.equal(readReputationHints(late).a.open_promises[0].overdue,true);
 assert.equal(advanceReputation(late).direct.length,1);
 const broken={...p,kind:"broken",promise_id,event_description:"София признала, что обещание не выполнила"};
 assert.equal(advanceReputation({...late,realMs:t+DAY,proposals:[broken],savedRows:[event(broken.event_description,["a","b"],t+DAY,1)]}).direct.length,1);
 const finished=advanceReputation({...late,proposals:[broken],savedRows:[event(broken.event_description,["a","b"],later,1)]});
 const h=readReputationHints({...late,previous:finished}).a;
 assert.equal(h.open_promises.length,0);assert.equal(h.opinions[0].firsthand.broken,1);
 assert.equal(advanceReputation({...late,previous:finished,proposals:[broken],savedRows:[event(broken.event_description,["a","b"],later,2)]}).direct.length,2);
});
test("reported information requires saved scoped disclosure and cannot become firsthand",()=>{
 const s=advanceReputation(args),at=t+DAY;
 const tr={sender_character_id:"a",recipient_character_id:"c",source_event_key:e.event_key};
 const row={...event("Алина рассказала Виктории о помощи",["a","c"],at),event_key:base.runKey+":knowledge-transfer:0",event_type:"disclosure"};
 const next={...base,previous:s,realMs:at,realStart:t,transfers:[tr],sourceRows:[e],savedRows:[row]};
 assert.equal(advanceReputation({...next,savedRows:[]}).reported.length,0);
 assert.equal(advanceReputation({...next,sourceRows:[]}).reported.length,0);
 const n=advanceReputation(next),h=readReputationHints({...next,previous:n}).c.opinions[0];
 assert.equal(h.firsthand.helpful,0);assert.deepEqual(h.reported,[{kind:"helpful",source_character_id:"a"}]);
 assert.deepEqual(advanceReputation({...next,previous:n}),n);
 const recursive={...next,previous:n,transfers:[{...tr,sender_character_id:"c",recipient_character_id:"a",source_event_key:row.event_key}],sourceRows:[row]};
 assert.equal(advanceReputation(recursive).reported.length,1);
});
