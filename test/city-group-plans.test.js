import test from "node:test";
import assert from "node:assert/strict";
import {mergePublicGroupPlans,readPublicGroupPlans,projectPublicGroupPlans} from "../src/city-group-plans.js";
const roster=[{id:"s",name:"София",age:27},{id:"d",name:"Дмитрий",age:29},{id:"a",name:"Анна",age:17},{id:"m",name:"Макс",age:35}];
const now=new Date("2026-12-07T18:00:00Z");
const base={participant_ids:["s","d"],location_id:"cafe",activity:"coffee",starts_at:"2026-12-07T19:00:00Z",ends_at:"2026-12-07T20:00:00Z"};
test("joint plans accept only known adult participants, public locations and non-conflicting intervals",()=>{
 const plans=mergePublicGroupPlans([],[
   {...base,participant_ids:["s","a"]},{...base,participant_ids:["s","m"]},
   {...base,location_id:"home"},{...base,activity:"secret"},
   {...base,starts_at:"2026-12-07T16:30:00Z",ends_at:"2026-12-07T19:00:00Z"},
   {...base,starts_at:"2026-12-08T10:00:00Z",ends_at:"2026-12-08T11:00:00Z"},
   {...base,private_note:"never exposed"},base,{...base,location_id:"restaurant",activity:"meal"}
 ],roster,now);
 assert.equal(plans.length,1);assert.deepEqual(plans[0].participant_ids,["d","s"]);
 assert.equal(plans[0].private_note,undefined);
 assert.deepEqual(mergePublicGroupPlans(plans,[base],roster,now),plans);
 const rows=projectPublicGroupPlans(plans,roster,now);
 assert.equal(rows.length,2);assert.equal(rows[0].kind,"group_plan");
 assert.deepEqual(rows[0].companions,["София"]);
 assert.deepEqual(projectPublicGroupPlans(plans,roster,now,{active:true,occupiedIds:["s"]}),[]);
 assert.deepEqual(readPublicGroupPlans(plans,roster,new Date("2026-12-07T20:01:00Z")),[]);
 assert.deepEqual(projectPublicGroupPlans(plans,roster,new Date("2026-12-07T20:01:00Z")),[]);
});
