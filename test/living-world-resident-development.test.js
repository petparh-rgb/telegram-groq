import test from "node:test";
import assert from "node:assert/strict";
import {advanceDevelopment,readDevelopmentHints,readDevelopmentLocationWeights} from "../src/living-world/resident-development.js";
import {readInitiativeOptions} from "../src/living-world/resident-initiative.js";
const DAY=86400000,t=Date.parse("2026-12-07T17:10:00Z");
const characters=[{id:"a",name:"Алина",age:26,personality:"Спокойная"},{id:"b",name:"София",age:27},{id:"d",name:"Макс",age:30}];
const base={worldId:"w",characters,realMs:t,realStart:t-DAY,runKey:"worldlife:w:s:checkpoint"};
const p={actor_id:"a",topic:"walking",outcome:"positive",lesson:"pace",event_description:"Алина закончила прогулку и решила не торопиться"};
function event(description,at=t,n=0){
 return {world_id:"w",event_type:"offscreen",event_key:base.runKey+":event:"+n,description,participant_ids:["a"],known_by:["a"],occurred_at:new Date(at).toISOString()};
}
const e=event(p.event_description),args={...base,proposals:[p],savedRows:[e]};
test("development requires unique new firsthand individual evidence, never changes character",()=>{
 const before=structuredClone(characters),s=advanceDevelopment(args);
 assert.equal(s.items.length,1);assert.deepEqual(characters,before);
 assert.equal(readDevelopmentHints({...base,previous:s}).a[0].signal,"exploring");
 assert.deepEqual(readDevelopmentHints({...base,previous:s}).a[0].lessons,["pace"]);
 assert.equal(readDevelopmentHints({...base,previous:s}).b,undefined);
 for(const patch of [{savedRows:[]},{savedRows:[e,e]},{savedRows:[{...e,known_by:["a","b"]}]},{savedRows:[{...e,participant_ids:["a","b"]}]},{savedRows:[{...e,world_id:"other"}]},{occupiedIds:["a"]},{proposals:[{...p,actor_id:"d"}]}]){
  assert.equal(advanceDevelopment({...args,...patch}).items.length,0);
 }
 assert.deepEqual(advanceDevelopment({...args,previous:s}),s);
});
test("interests require different days, decay with age, and influence optional destinations only",()=>{
 const s=advanceDevelopment(args);
 const sameDay=t+60000;
 const x=advanceDevelopment({...args,previous:s,realMs:sameDay,savedRows:[event(p.event_description,sameDay,1)]});
 assert.equal(readDevelopmentHints({...base,previous:x,realMs:sameDay}).a[0].signal,"exploring");
 const later=t+DAY;
 const n=advanceDevelopment({...args,previous:s,realMs:later,realStart:t,savedRows:[event(p.event_description,later,2)]});
 assert.equal(readDevelopmentHints({...base,previous:n,realMs:later}).a[0].signal,"emerging_interest");
 assert.equal(readDevelopmentLocationWeights({previous:n,actorId:"a",worldId:"w",realMs:later}).park,2);
 assert.deepEqual(readDevelopmentLocationWeights({previous:n,actorId:"b",worldId:"w",realMs:later}),{});
 assert.deepEqual(readDevelopmentHints({...base,previous:n,realMs:later+91*DAY}),{});
 const options=readInitiativeOptions({characters,worldId:"w",cityMs:t,realMs:later,world:{living_world_resident_development:n}});
 const a=options.find(o=>o.actor_id==="a");
 assert.ok(a);assert.equal(a.options.find(o=>o.choice==="park").experience_weight,2);
 assert.equal(a.options.find(o=>o.choice==="mall").experience_weight,0);
});
test("negative experiences suggest reconsideration without forcing a trait or decision",()=>{
 const bad={...p,topic:"shopping",outcome:"negative",lesson:"check_details",event_description:"Алина пожалела о поспешной покупке"};
 const s=advanceDevelopment({...base,proposals:[bad],savedRows:[event(bad.event_description)]});
 const n=advanceDevelopment({...base,previous:s,realMs:t+DAY,realStart:t,proposals:[bad],savedRows:[event(bad.event_description,t+DAY,1)]});
 const h=readDevelopmentHints({...base,previous:n,realMs:t+DAY}).a[0];
 assert.equal(h.signal,"reconsider");assert.equal(h.negative,2);
 assert.equal(readDevelopmentLocationWeights({previous:n,actorId:"a",worldId:"w",realMs:t+DAY}).mall,-2);
 assert.deepEqual(readDevelopmentHints({...base,previous:n,realMs:t+DAY,occupiedIds:["a"]}),{});
});
