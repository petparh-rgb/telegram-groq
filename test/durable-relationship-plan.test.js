import test from "node:test";
import assert from "node:assert/strict";
import { loadOrCreateRelationshipPlan, normalizeRelationshipChange, applyStoredRelationshipChange } from "../src/durable-relationship-plan.js";
test("stored plans are reused after restart including deliberately empty plans",async()=>{
 const plans=new Map();let calls=0;
 const db=async(table,params,method,body)=>{
  assert.equal(table,"story_relationship_plans");
  if(method==="POST"){const key=body.turn_id+":"+body.kind;if(!plans.has(key))plans.set(key,body.changes);return null;}
  const key=params.turn_id.slice(3)+":"+params.kind.slice(3);
  return plans.has(key)?[{changes:plans.get(key)}]:[];
 };
 const calc=async()=>{calls++;return [{character_id:"a",trust:3}];};
 assert.deepEqual(await loadOrCreateRelationshipPlan(db,"1","pair",calc),[{character_id:"a",trust:3}]);
 assert.deepEqual(await loadOrCreateRelationshipPlan(db,"1","pair",async()=>{throw Error("must not recalculate");}),[{character_id:"a",trust:3}]);
 assert.equal(calls,1);
 assert.deepEqual(await loadOrCreateRelationshipPlan(db,"1","player",async()=>[]),[]);
 assert.deepEqual(await loadOrCreateRelationshipPlan(db,"1","player",async()=>{throw Error("must not recalculate empty plan");}),[]);
});
test("failed analysis never persists an empty plan or applies changes",async()=>{
 let writes=0;const db=async(t,p,m)=>{if(m==="POST")writes++;return [];};
 await assert.rejects(loadOrCreateRelationshipPlan(db,"1","pair",async()=>{throw Error("model failure");}),/model failure/);
 assert.equal(writes,0);
});
test("normalizes model deltas and validates RPC confirmation",async()=>{
 assert.deepEqual(normalizeRelationshipChange({character_id:"a",trust:18,affection:-19,tension:2.7}).trust,5);
 assert.equal(normalizeRelationshipChange({affection:-19}).affection,-5);
 assert.equal(normalizeRelationshipChange({tension:2.7}).tension,3);
 const change={character_id:"a",target_character_id:"b"};
 await assert.rejects(applyStoredRelationshipChange(async()=>({ok:false}),"1","pair",change),/not confirmed/);
 const result=await applyStoredRelationshipChange(async(t,p,m,b)=>{assert.equal(b.p_key,"a:b");return {ok:true,replayed:true};},"1","pair",change);
 assert.equal(result.replayed,true);
});
