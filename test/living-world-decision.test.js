import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionState,applyWorldDecision,availableWorldDecisions} from "../src/living-world/decision-engine.js";
const t=Date.parse("2026-12-07T12:00:00Z");
const initial=()=>createDecisionState({worldId:"w",playerId:"max",cityMs:t,residents:[{id:"a",locationId:"center"},{id:"b",locationId:"cafe",occupied:true},{id:"c",locationId:null}]});
const action=(state,extra={})=>({id:"one",worldId:"w",actorId:"a",revision:state.revision,type:"depart",destinationId:"cafe",...extra});
test("departure and arrival are separate confirmed events with no teleportation",()=>{
 const s=initial(),d=applyWorldDecision(s,action(s),t);
 assert.equal(d.ok,true);assert.equal(d.state.people.a.locationId,null);assert.equal(s.people.a.locationId,"center");assert.equal(s.events.length,0);
 const arrive=action(d.state,{id:"two",type:"arrive"});
 assert.equal(applyWorldDecision(d.state,arrive,t+299999).reason,"too_early");
 const a=applyWorldDecision(d.state,arrive,t+300000);
 assert.equal(a.ok,true);assert.equal(a.state.people.a.locationId,"cafe");assert.equal(a.state.events.length,2);
});
test("rejects cross-world, unknown actors, player control and occupied residents",()=>{
 const s=initial();
 for(const [patch,reason] of [[{worldId:"other"},"wrong_world"],[{actorId:"max"},"unknown_or_player_actor"],[{actorId:"x"},"unknown_or_player_actor"],[{actorId:"b"},"actor_occupied"]]){
  const r=applyWorldDecision(s,action(s,patch),t);assert.equal(r.reason,reason);assert.equal(r.state,s);assert.equal(r.event,null);
 }
});
test("rejects stale revision, duplicate action and backward clock",()=>{
 const s=initial(),a=applyWorldDecision(s,action(s),t).state;
 assert.equal(applyWorldDecision(a,action(a),t).reason,"duplicate_action");
 assert.equal(applyWorldDecision(a,action(s,{id:"two"}),t).reason,"stale_revision");
 assert.equal(applyWorldDecision(a,action(a,{id:"two"}),t-1).reason,"invalid_clock");
});
test("route validation rejects nonadjacent, private and closed club destinations",()=>{
 const s=initial();
 for(const destinationId of ["gym","home","nightclub","missing"])assert.equal(applyWorldDecision(s,action(s,{destinationId}),t).reason,"route_unavailable");
 assert.equal(applyWorldDecision(s,action(s,{destinationId:"nightclub"}),t+10*3600000).ok,true);
});
test("unknown and occupied residents have no fabricated position or candidates",()=>{
 const s=initial();
 assert.deepEqual(availableWorldDecisions(s,"c",t),[]);assert.deepEqual(availableWorldDecisions(s,"b",t),[]);
 assert.deepEqual(availableWorldDecisions(s,"max",t),[]);
 assert.equal(applyWorldDecision(s,action(s,{actorId:"c",type:"wait"}),t).ok,false);
 assert.ok(availableWorldDecisions(s,"a",t).some(a=>a.destinationId==="cafe"));
});
test("cancelled journey does not invent an arrival",()=>{
 const s=initial(),a=applyWorldDecision(s,action(s),t).state;
 const r=applyWorldDecision(a,action(a,{id:"cancel",type:"cancel_journey"}),t);
 assert.equal(r.ok,true);assert.equal(r.state.people.a.locationId,null);assert.equal(r.state.people.a.journey,null);
});
test("unsupported actions and mismatched arrivals produce no events",()=>{
 const s=initial();assert.equal(applyWorldDecision(s,action(s,{type:"invent_event"}),t).reason,"unsupported_action");
 assert.equal(applyWorldDecision(s,action(s,{type:"arrive"}),t).reason,"no_matching_journey");
});
test("invalid or duplicate initial roster cannot seed sandbox",()=>{
 for(const residents of [[{id:"a",locationId:"home"}],[{id:"max",locationId:"center"}],[{id:"a",locationId:null},{id:"a",locationId:null}]])assert.throws(()=>createDecisionState({worldId:"w",playerId:"max",cityMs:t,residents}));
});
