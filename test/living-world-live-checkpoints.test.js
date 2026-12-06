import test from "node:test";
import assert from "node:assert/strict";
import {capturePublicCheckpoint,readPublicCheckpointSummary,seedPublicCheckpoint} from "../src/living-world/live-checkpoints.js";
import {createCityClock,skipCityClock} from "../src/city-clock.js";
import {applyWorldDecision} from "../src/living-world/decision-engine.js";
const t=Date.parse("2026-12-07T12:00:00Z"),m=60000,iso=new Date(t).toISOString();
const input=()=>({worldId:"w",realMs:t,cityMs:t,lastSimulatedAt:iso,roster:[{id:"a",name:"Житель",age:26},{id:"b",name:"Житель",age:27},{id:"c",name:"Житель",age:28},{id:"d",name:"Макс",age:30},{id:"e",name:"Житель",age:29}],world:{per_character:{a:{public_location_id:"cafe",public_location_at:iso,private_notes:"NEVER_COPY"},b:{public_location_id:"home",public_location_at:iso},c:{public_location_id:"park",public_location_at:new Date(t-3*3600000).toISOString()},e:{living_world_trip_id:"lw-1",public_location_id:null}},living_world_execution:{revision:1,journeys:{e:{id:"lw-1"}}},private_text:"NEVER_COPY"}});
test("public snapshot contains only scoped fresh positions and no private fields",()=>{
 const i=input(),before=JSON.stringify(i),r=capturePublicCheckpoint(i);
 assert.equal(r.changed,true);assert.equal(JSON.stringify(i),before);
 assert.deepEqual(r.checkpoint.residents.map(x=>[x.id,x.status,x.locationId]),[["a","observed","cafe"],["b","unknown",null],["c","unknown",null],["e","in_transit",null]]);
 assert.doesNotMatch(JSON.stringify(r.checkpoint),/NEVER_COPY|private_notes|private_text/);
 assert.deepEqual(readPublicCheckpointSummary(r.world,"w"),{count:1,lastSavedAt:iso,observed:1,unknown:3});
});
test("checksum survives JSONB-like key reordering; altered data and foreign scope fail",()=>{
 const i=input(),r=capturePublicCheckpoint(i);
 const reorder=x=>Array.isArray(x)?x.map(reorder):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,reorder(x[k])])):x;
 assert.equal(readPublicCheckpointSummary(reorder(r.world),"w").count,1);
 assert.equal(readPublicCheckpointSummary(r.world,"other"),null);
 const corrupt=JSON.parse(JSON.stringify(r.world));corrupt.living_world_checkpoints.items[0].residents[0].locationId="park";
 assert.equal(readPublicCheckpointSummary(corrupt,"w"),null);
 assert.throws(()=>seedPublicCheckpoint(corrupt.living_world_checkpoints.items[0],"alt"),/Invalid/);
});
test("retains eight unique snapshots; repeated input is idempotent",()=>{
 const i=input();let w=i.world;
 for(let n=0;n<12;n++){const r=capturePublicCheckpoint({...i,world:w,realMs:t+n*m,cityMs:t+n*m});assert.equal(r.changed,true);w=r.world;}
 assert.equal(w.living_world_checkpoints.items.length,8);assert.equal(w.living_world_checkpoints.items[0].realMs,t+4*m);
 assert.equal(capturePublicCheckpoint({...i,world:w,realMs:t+11*m,cityMs:t+11*m}).changed,false);
 assert.equal(capturePublicCheckpoint({...i,world:w}).changed,false);
});
test("fork is isolated navigation only and does not invent an arrival",()=>{
 const r=capturePublicCheckpoint(input()),fork=seedPublicCheckpoint(r.checkpoint,"alt");
 assert.equal(fork.state.revision,0);assert.equal(fork.state.people.a.locationId,"cafe");assert.equal(fork.state.people.e.locationId,null);
 const next=applyWorldDecision(fork.state,{id:"a1",worldId:"alt",actorId:"a",revision:0,type:"depart",destinationId:"center"},t);
 assert.equal(next.ok,true);assert.equal(r.checkpoint.residents[0].locationId,"cafe");
 assert.throws(()=>seedPublicCheckpoint(r.checkpoint,"w"),/Invalid/);
});
test("pending clock, incoming call, disabled flag and invalid checkpoint time skip capture",()=>{
 const i=input(),clock=skipCityClock(createCityClock(t),t,3,0);
 assert.equal(capturePublicCheckpoint({...i,world:{...i.world,city_clock:clock,city_clock_processed_revision:0}}).changed,false);
 assert.equal(capturePublicCheckpoint({...i,world:{...i.world,pending_incoming_call:{}}}).changed,false);
 assert.equal(capturePublicCheckpoint({...i,enabled:false}).changed,false);
 assert.equal(capturePublicCheckpoint({...i,lastSimulatedAt:"bad"}).changed,false);
});
