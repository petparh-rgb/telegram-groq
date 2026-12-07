import test from "node:test";
import assert from "node:assert/strict";
import {buildChanceEncounters,buildEncounterWeights,buildSocialReadinessWeights} from "../src/city-chance-encounters.js";
import {getCityRoutine} from "../src/city-routines.js";
const chars=["София","Алина","Анна","Артём","Дмитрий","Илья","Виктория","Влад","Дарья","Сюзи"].map((name,i)=>({name,id:"c"+i,age:28}));
const from="2026-12-06T12:00:00Z",to="2026-12-06T15:00:00Z";
test("chance encounters are bounded forecast opportunities, not events",()=>{
 const options={characters:chars,from,to,seed:"world"};
 const result=buildChanceEncounters(options);
 assert.ok(result.opportunities.length>0&&result.opportunities.length<=3);
 assert.deepEqual(buildChanceEncounters(options),result);
 const seen=new Set();
 for(const chance of result.opportunities){
   assert.equal(chance.basis,"schedule_overlap");
   assert.equal(chance.participant_ids.length,2);
   for(const id of chance.participant_ids){
     assert.ok(!seen.has(id));seen.add(id);
     const routine=getCityRoutine(chars.find(c=>c.id===id),new Date(chance.starts_at));
     assert.equal(routine.locationId,chance.location_id);
     assert.equal(routine.activity,"Свободное время");
   }
 }
 assert.equal(result.events,undefined);
 const retry=buildChanceEncounters({...options,cooldowns:result.cooldowns});
 assert.ok(retry.opportunities.every(o=>!result.opportunities.some(p=>JSON.stringify(p.participant_ids)===JSON.stringify(o.participant_ids))));
 assert.deepEqual(buildChanceEncounters({...options,occupiedIds:chars.map(c=>c.id)}).opportunities,[]);
 assert.deepEqual(buildChanceEncounters({...options,characters:chars.map(c=>({...c,age:17}))}).opportunities,[]);
 assert.deepEqual(buildChanceEncounters({...options,plans:[{participant_ids:chars.map(c=>c.id),starts_at:from,ends_at:to}]}).opportunities,[]);
 assert.deepEqual(buildChanceEncounters({...options,from:to}).opportunities,[]);
});

test("relationship preferences remain internal, directional and bounded to the roster",()=>{
 const a=chars[0].id,b=chars[1].id;
 const rows=[{character_id:a,target_character_id:b,trust:100,affection:100,tension:0,history:"PRIVATE"},
 {character_id:b,target_character_id:a,trust:0,affection:0,tension:100},
 {character_id:a,target_character_id:"outside",trust:100},
 {character_id:a,target_character_id:b,trust:100,affection:100,tension:0}];
 const weights=buildEncounterWeights(rows,chars);
 assert.equal(weights.size,1);
 assert.ok(Math.abs(weights.get(JSON.stringify([a,b].sort()))+0.3)<1e-8);
 const options={characters:chars,from,to,seed:"world",relationshipRows:rows};
 const result=buildChanceEncounters(options);
 assert.deepEqual(result,buildChanceEncounters(options));
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE|affection|trust|tension/);
});

test("social readiness uses only valid committed needs and existing initiative, without exposing scores",()=>{
 const at=Date.parse(from),people=[{id:"a",name:"Анна",age:30,initiative:8},{id:"b",name:"Иван",age:30,initiative:8},{id:"c",name:"Павел",age:30,initiative:1},{id:"d",name:"Ольга",age:30,initiative:10},{id:"e",name:"Елена",age:30,initiative:8},{id:"max",name:"Макс",age:30}];
 const base={version:1,updatedAt:at,rest:20,recreation:30,social:100};
 const values={a:base,b:{...base,rest:100,social:10},e:{...base,updatedAt:at+1},max:base};
 const scores=buildSocialReadinessWeights(people,values,at);
 assert.ok(scores.get("a")>0);assert.ok(scores.get("b")<0);assert.ok(scores.get("c")<0);assert.ok(scores.get("d")>0);assert.equal(scores.get("e"),0);assert.equal(scores.has("max"),false);
 assert.equal(buildSocialReadinessWeights(people,{a:{...base,social:101}},at).get("a"),0);
 const opts={characters:chars,from,to,seed:"world",needsById:Object.fromEntries(chars.map(c=>[c.id,base]))};
 const result=buildChanceEncounters(opts);assert.deepEqual(result,buildChanceEncounters(opts));assert.doesNotMatch(JSON.stringify(result),/social|initiative|readiness|rest/);
 assert.deepEqual(buildChanceEncounters({...opts,occupiedIds:chars.map(c=>c.id)}).opportunities,[]);
});
