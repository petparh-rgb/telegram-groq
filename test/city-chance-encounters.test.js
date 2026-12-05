import test from "node:test";
import assert from "node:assert/strict";
import {buildChanceEncounters} from "../src/city-chance-encounters.js";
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
