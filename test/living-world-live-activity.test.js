import test from "node:test";
import assert from "node:assert/strict";
import {observePublicPlanPresence,readOwnPublicActivity,projectUnifiedActivity,readConfirmedPlanPresence} from "../src/living-world/live-activity.js";
const t=Date.parse("2026-12-06T15:00:00Z"),m=60000,iso=v=>new Date(v).toISOString();
const roster=[{id:"a",name:"Житель А",age:26},{id:"b",name:"Житель Б",age:27},{id:"c",name:"Житель В",age:28}];
const p={participant_ids:["a","b"],location_id:"cafe",activity:"coffee",starts_at:iso(t-10*m),ends_at:iso(t+50*m)};
const state=()=>({public_group_plans:[p],per_character:{a:{public_location_id:"cafe",public_location_at:iso(t)},b:{public_location_id:"cafe",public_location_at:iso(t)},c:{public_location_id:"cafe",public_location_at:iso(t)}}});
const input=world=>({worldId:"w",world,roster,realMs:t,cityMs:t});
test("matching fresh public observations record co-presence once, not meeting completion",()=>{
 const w=state(),before=JSON.stringify(w),a=observePublicPlanPresence(input(w));
 assert.equal(a.observations,1);assert.equal(a.world.living_world_presence.events[0].type,"public_co_presence");
 assert.equal(JSON.stringify(w),before);assert.equal(observePublicPlanPresence(input(a.world)).changed,false);
 assert.equal(a.world.public_group_plans[0],p);
 assert.equal(readOwnPublicActivity({...input(a.world),actorId:"a"}).length,1);
 assert.equal(readOwnPublicActivity({...input(a.world),actorId:"c"}).length,0);
});
test("different observation timestamps, unknown, stale and forecast-only locations cannot confirm presence",()=>{
 for(const b of [{public_location_id:"cafe",public_location_at:iso(t-m)},{public_location_id:"park",public_location_at:iso(t)},{public_location_id:"cafe"},{}]){
  const w=state();w.per_character.b=b;assert.equal(observePublicPlanPresence(input(w)).changed,false);
 }
 const w=state();w.per_character.a.public_location_at=w.per_character.b.public_location_at=iso(t-20*m);
 assert.equal(observePublicPlanPresence(input(w)).changed,false);
});
test("no attendance outside plan interval or in a pending call",()=>{
 const w=state();assert.equal(observePublicPlanPresence({...input(w),cityMs:t+60*m}).changed,false);
 assert.equal(observePublicPlanPresence(input({...w,pending_incoming_call:{}})).changed,false);
});
test("unified journal uses committed movement and scoped terminal call metadata only",()=>{
 const w=state();w.living_world_execution={journal:[{id:"lw-1",worldId:"w",actorId:"a",knownBy:["a"],type:"arrive",locationId:"cafe",cityMs:t,recordedAt:iso(t)},{id:"foreign",worldId:"other",actorId:"a",knownBy:["a"],type:"arrive",locationId:"cafe",cityMs:t,recordedAt:iso(t)}]};
 const calls=[{id:"call1",story_id:"s1",call_type:"outgoing",receiver_id:"a",status:"completed",ended_at:iso(t),context:"secret transcript"},{id:"call2",story_id:"s2",call_type:"outgoing",receiver_id:"b",status:"completed",ended_at:iso(t)},{id:"call3",story_id:"s1",call_type:"incoming",caller_id:"b",status:"active",started_at:iso(t)}];
 const rows=projectUnifiedActivity({...input(w),calls,stories:[{id:"s1",world_id:"w"},{id:"s2",world_id:"other"}]});
 assert.equal(rows.length,2);assert.doesNotMatch(JSON.stringify(rows),/secret transcript|call2|call3|foreign/);
 assert.equal(readOwnPublicActivity({...input(w),actorId:"b"}).length,0);
 assert.equal(readOwnPublicActivity({...input(w),actorId:"a"})[0].id,"lw-1");
});

test("identical replay events are deduplicated and conflicting event identities are withheld",()=>{
 const w=state(),event={id:"lw-1",worldId:"w",actorId:"a",knownBy:["a"],type:"arrive",locationId:"cafe",cityMs:t,recordedAt:iso(t)};
 w.living_world_execution={journal:[event,{...event}]};
 assert.equal(readOwnPublicActivity({...input(w),actorId:"a"}).length,1);
 assert.equal(projectUnifiedActivity(input(w)).length,1);
 w.living_world_execution.journal.push({...event,locationId:"park"});
 assert.equal(readOwnPublicActivity({...input(w),actorId:"a"}).length,0);
 assert.equal(projectUnifiedActivity(input(w)).length,0);
});

test("staggered committed arrivals establish co-presence only while both remain present",()=>{
 const w=state();w.per_character.a.public_location_at=iso(t-2*m);
 const arrive=(actorId,revision,at)=>({id:"lw-"+revision,worldId:"w",actorId,knownBy:[actorId],type:"arrive",tripId:"lw-1",revision,locationId:"cafe",cityMs:at,recordedAt:iso(at)});
 w.living_world_execution={journal:[arrive("a",2,t-2*m),arrive("b",3,t)]};
 const result=observePublicPlanPresence(input(w));
 assert.equal(result.observations,1);assert.equal(result.world.living_world_presence.events[0].recordedAt,iso(t));
 assert.equal(result.world.living_world_presence.events[0].type,"public_co_presence");
 assert.equal(observePublicPlanPresence(input(result.world)).changed,false);
 const departed=structuredClone(w);departed.living_world_execution.journal.push({id:"lw-4",worldId:"w",actorId:"a",knownBy:["a"],type:"depart",revision:4,cityMs:t,recordedAt:iso(t),fromId:"cafe",toId:"park"});
 assert.equal(observePublicPlanPresence(input(departed)).changed,false);
 const ambiguous=structuredClone(w);ambiguous.living_world_execution.journal.push({...ambiguous.living_world_execution.journal[0],locationId:"park"});
 assert.equal(observePublicPlanPresence(input(ambiguous)).changed,false);
 const missing=structuredClone(w);missing.living_world_execution.journal.shift();assert.equal(observePublicPlanPresence(input(missing)).changed,false);
});

test("meeting evidence is scoped to an exact agreement and its unoccupied participants",()=>{
 const observed=observePublicPlanPresence(input(state())).world;
 const args={...input(observed),plans:[p]};
 const evidence=readConfirmedPlanPresence(args);
 assert.equal(evidence.length,1);assert.deepEqual(evidence[0].participant_ids,["a","b"]);assert.equal(evidence[0].observed_city_at,iso(t));
 assert.deepEqual(readConfirmedPlanPresence({...args,occupiedIds:["a"]}),[]);
 assert.deepEqual(readConfirmedPlanPresence({...args,worldId:"foreign"}),[]);
 assert.deepEqual(readConfirmedPlanPresence({...args,plans:[{...p,location_id:"park"}]}),[]);
 const event=observed.living_world_presence.events[0];
 const conflicting=structuredClone(observed);conflicting.living_world_presence.events.push({...event,knownBy:["a","c"]});
 assert.deepEqual(readConfirmedPlanPresence({...args,world:conflicting}),[]);
});

test("verified early arrivals count only after a live in-window check",()=>{
 const w=state(),before=t-11*m;
 w.per_character.a.public_location_at=w.per_character.b.public_location_at=iso(before);
 w.living_world_execution={journal:[...p.participant_ids.map((actorId,i)=>({
   id:"lw-"+(i+2),worldId:"w",actorId,knownBy:[actorId],type:"arrive",tripId:"lw-1",revision:i+2,
   locationId:"cafe",cityMs:before,recordedAt:iso(before),
 }))]};
 assert.equal(observePublicPlanPresence({...input(w),realMs:before,cityMs:before}).observations,0);
 const result=observePublicPlanPresence(input(w));
 assert.equal(result.observations,1);
 assert.equal(result.world.living_world_presence.events[0].recordedAt,iso(t));
 assert.equal(result.world.living_world_presence.events[0].cityMs,t);
});
