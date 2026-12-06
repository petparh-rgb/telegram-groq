import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionState,applyWorldDecision} from "../src/living-world/decision-engine.js";
import {projectResidentNeeds,findDecisionRoute,planResidentDay,selectResidentPlans} from "../src/living-world/resident-planner.js";
const t=Date.parse("2026-12-07T12:00:00Z");
const h=3600000;
const state=(residents=[{id:"a",locationId:"center"}])=>createDecisionState({worldId:"w",playerId:"max",cityMs:t,residents});
const noRoutine=()=>null;
const plan=(s,p,at=t,routine=noRoutine)=>planResidentDay(s,p.id,p,at,{routine});
test("needs accumulate by elapsed virtual hours, are bounded, and do not mutate a snapshot",()=>{
 const n={updatedAt:t,hunger:60,rest:10,recreation:99};
 assert.deepEqual(projectResidentNeeds(n,t+2*h),{hunger:72,rest:18,recreation:100});
 assert.equal(n.hunger,60);assert.equal(projectResidentNeeds(n,t+100*h).rest,100);
});
test("public route respects graph, private rooms and closing hours at both ends of a leg",()=>{
 assert.deepEqual(findDecisionRoute("center","gym",t),["center","mall","gym"]);
 assert.deepEqual(findDecisionRoute("center","home",t),[]);
 assert.deepEqual(findDecisionRoute("center","nightclub",t),[]);
 assert.deepEqual(findDecisionRoute("center","nightclub",Date.parse("2026-12-07T22:00:00Z")),["center","nightclub"]);
 assert.deepEqual(findDecisionRoute("center","nightclub",Date.parse("2026-12-08T05:58:00Z")),[]);
});
test("mandatory routine overrides goals and needs without creating attendance",()=>{
 const s=state(),p={id:"a",goals:[{id:"g",kind:"meal",destinationId:"cafe",priority:100,expiresAt:t+h}],needs:{hunger:100}};
 const r=plan(s,p,t,()=>({locationId:"office",activity:"Рабочие дела"}));
 assert.equal(r.goal.kind,"routine");assert.equal(r.action.destinationId,"office");assert.equal(s.events.length,0);assert.equal(s.people.a.locationId,"center");
});
test("existing city routine is used for a registered character",()=>{
 const s=state();const r=planResidentDay(s,"a",{id:"a",name:"Алина",age:26},t);
 assert.equal(r.goal.kind,"routine");assert.equal(r.goal.destinationId,"office");
});
test("private routine cannot become a public movement proposal",()=>{
 assert.equal(plan(state(),{id:"a"},t,()=>({locationId:"home",activity:"Дома по расписанию"})).status,"nonpublic_routine");
});
test("prioritized explicit goals ignore expired goals and plan only the first edge",()=>{
 const s=state(),p={id:"a",goals:[{id:"old",kind:"meal",destinationId:"cafe",priority:100,expiresAt:t},{id:"next",kind:"training",destinationId:"gym",priority:80,expiresAt:t+h}]};
 const r=plan(s,p);assert.equal(r.goal.id,"next");assert.deepEqual(r.route,["center","mall","gym"]);assert.deepEqual(r.action,{type:"depart",destinationId:"mall"});
 assert.equal(plan(s,{id:"a",goals:[{id:"short",kind:"training",destinationId:"gym",priority:80,expiresAt:t+600000}]}).status,"goal_expires_before_arrival");
});
test("urgent need uses preferred reachable destination and arrival does not satisfy the need",()=>{
 const p={id:"a",needs:{updatedAt:t,hunger:90,rest:20},preferences:{hunger:"restaurant"}};
 const r=plan(state(),p);assert.equal(r.goal.destinationId,"restaurant");
 const arrived=state([{id:"a",locationId:"restaurant"}]);
 assert.equal(plan(arrived,p).status,"at_destination");assert.equal(p.needs.hunger,90);
});
test("occupied, unknown and mismatched residents receive no autonomous action",()=>{
 const s=state([{id:"a",locationId:"center",occupied:true},{id:"b",locationId:null},{id:"c",locationId:"center"}]);
 assert.equal(plan(s,{id:"a"}).status,"occupied");assert.equal(plan(s,{id:"b"}).status,"unknown_position");
 assert.equal(planResidentDay(s,"c",{id:"a"},t,{routine:noRoutine}).status,"profile_unconfirmed");
 assert.equal(plan(s,{id:"max"}).status,"unavailable");
});
test("existing journey must arrive before a new goal can be considered",()=>{
 const s=state(),d=applyWorldDecision(s,{id:"depart",worldId:"w",actorId:"a",revision:0,type:"depart",destinationId:"cafe"},t);
 assert.equal(plan(d.state,{id:"a"}).status,"in_transit");
 assert.deepEqual(plan(d.state,{id:"a"},t+300000).action,{type:"arrive",destinationId:"cafe"});
});
test("fair queue covers 50 ready residents, at most six per cycle",()=>{
 const people=Array.from({length:50},(_,i)=>({id:"p"+String(i).padStart(2,"0"),locationId:"center"}));
 const s=state(people),profiles=people.map(p=>({id:p.id,needs:{updatedAt:t,hunger:90}}));
 const last={},seen=new Set();
 for(let i=0;i<9;i++){
  const result=selectResidentPlans(s,profiles,t+i*60000,{lastCommittedAt:last,routine:noRoutine});
  assert.ok(result.length<=6);
  for(const r of result){seen.add(r.actorId);last[r.actorId]=t+i*60000;}
 }
 assert.equal(seen.size,50);
});
test("planning alone does not rotate priority; confirmed event does",()=>{
 const people=Array.from({length:8},(_,i)=>({id:"p"+i,locationId:"center"})),s=state(people);
 const profiles=people.map(p=>({id:p.id,needs:{hunger:90,updatedAt:t}}));
 const pick=(st)=>selectResidentPlans(st,profiles,t,{routine:noRoutine,limit:1});
 assert.equal(pick(s)[0].actorId,"p0");assert.equal(pick(s)[0].actorId,"p0");
 const next=applyWorldDecision(s,{id:"done",worldId:"w",actorId:"p0",revision:0,type:"wait"},t).state;
 assert.equal(pick(next)[0].actorId,"p1");
});
