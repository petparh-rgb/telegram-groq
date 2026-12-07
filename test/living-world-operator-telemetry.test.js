import test from "node:test";
import assert from "node:assert/strict";
import {appendOperatorTelemetry,readOperatorTelemetry,OPERATOR_TELEMETRY_LIMIT,OPERATOR_TELEMETRY_MAX_AGE_MS,OPERATOR_HEALTH_FRESH_MS} from "../src/living-world/operator-telemetry.js";
const now=Date.parse("2026-12-07T08:30:00Z");
const worldId="world-1";
const event=(overrides={})=>({kind:"decision",module:"resident_planner",realMs:now,cityMs:now+3600000,sourceRevision:1,attempt:0,actorId:"resident-a",code:"ready",...overrides});
const append=(state,e,overrides={})=>appendOperatorTelemetry({worldId,state,event:e,now,...overrides});
const read=(state,overrides={})=>readOperatorTelemetry({worldId,state,actorIds:["resident-a"],now,...overrides});

test("records structured decision codes without storing private or arbitrary fields",()=>{
 const e=event({reason:"PRIVATE",prompt:"PRIVATE",rawError:"PRIVATE",token:"PRIVATE",outcome:"executed"});
 const result=append(undefined,e);
 assert.equal(result.changed,true);
 assert.equal(result.state.events[0].outcome,"planned");
 assert.ok(!JSON.stringify(result.state).includes("PRIVATE"));
 assert.equal(read(result.state).decisions[0].code,"ready");
 assert.equal(append(result.state,event({code:"depart",sourceRevision:2})).changed,false);
});
test("distinguishes confirmed executor outcomes from planned or blocked actions",()=>{
 let state;
 for(const [i,module,code] of [[1,"resident_planner","unknown_position"],[2,"movement_executor","depart"],[3,"movement_executor","route_unavailable"],[4,"movement_executor","arrive"]]){
  const result=append(state,event({sourceRevision:i,module,code}));
  assert.equal(result.changed,true);state=result.state;
 }
 assert.deepEqual(read(state).decisions.map(e=>e.outcome),["executed","cancelled","executed","blocked"]);
 assert.equal(read(state).errors.length,0);
});
test("deduplicates retries, rejects conflicting occurrence IDs and leaves inputs unchanged",()=>{
 const state=append(null,event()).state,before=structuredClone(state);
 assert.equal(append(state,event()).reason,"duplicate");
 assert.equal(append(state,event({code:"idle"})).reason,"identity_conflict");
 const second=append(state,event({sourceRevision:2}));
 assert.equal(second.state.events.length,2);
 assert.deepEqual(state,before);
});
test("rejects foreign state, future data, unknown codes and prototype keys",()=>{
 const state=append(null,event()).state;
 assert.equal(read(state,{worldId:"world-2"}).status,"unavailable");
 assert.equal(append(state,event(),{worldId:"world-2"}).reason,"invalid_state");
 assert.equal(append(null,event({realMs:now+1})).reason,"invalid_event");
 assert.equal(append(null,event({actorId:"__proto__"})).reason,"invalid_event");
 assert.equal(append(null,event({code:"raw sensitive reason"})).reason,"invalid_event");
 assert.equal(read(state,{actorIds:["resident-a","resident-a"]}).status,"unavailable");
 assert.equal(read(state,{actorIds:["resident-b"]}).decisions.length,0);
});
test("reports only recorded module health, handles stale health and error recovery",()=>{
 let state;
 assert.equal(read(state).status,"not_recorded");
 assert.ok(read(state).health.every(m=>m.status==="unknown"));
 const err={kind:"error",module:"ai_providers",realMs:now-1000,sourceRevision:1,attempt:0,code:"rate_limited",message:"PRIVATE"};
 state=append(state,err).state;
 const lookup=result=>result.health.find(m=>m.module==="ai_providers");
 assert.equal(lookup(read(state)).status,"error");
 assert.equal(read(state).errors.length,1);
 state=append(state,{kind:"health",module:"ai_providers",realMs:now,sourceRevision:2,attempt:0,code:"success"}).state;
 assert.equal(lookup(read(state)).status,"success");
 assert.equal(lookup(read(state)).lastSuccessAt,now);
 assert.equal(lookup(read(state,{now:now+OPERATOR_HEALTH_FRESH_MS+1})).status,"stale");
 assert.equal(read(state).errors.length,1);
 assert.ok(!JSON.stringify(state).includes("PRIVATE"));
});
test("retains a bounded recent history rather than claiming completeness",()=>{
 let state;
 for(let i=0;i<OPERATOR_TELEMETRY_LIMIT+8;i++){
  const result=append(state,event({sourceRevision:i,realMs:now-1000+i}));
  assert.equal(result.changed,true);state=result.state;
 }
 assert.equal(state.events.length,OPERATOR_TELEMETRY_LIMIT);
 assert.equal(state.events[0].sourceRevision,8);
 assert.equal(read(state).completeHistory,false);
 const later=now+OPERATOR_TELEMETRY_MAX_AGE_MS+1;
 assert.equal(read(state,{now:later}).decisions.length,0);
 assert.equal(append(state,event({sourceRevision:999}),{now:later}).reason,"invalid_event");
 const result=append(state,event({sourceRevision:999,realMs:later}),{now:later});
 assert.equal(result.state.events.length,1);
});
test("malformed persisted telemetry fails closed",()=>{
 const state=append(null,event()).state;
 assert.equal(read({...state,events:[...state.events,...state.events]}).status,"unavailable");
 assert.equal(append({...state,version:2},event({sourceRevision:2})).reason,"invalid_state");
});
