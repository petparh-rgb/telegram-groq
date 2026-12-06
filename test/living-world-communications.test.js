import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionState,applyWorldDecision,availableWorldDecisions} from "../src/living-world/decision-engine.js";
import {createMemoryDecisionStore,createWorldDecisionService} from "../src/living-world/decision-store.js";
import {createPersonalMemoryReader} from "../src/living-world/personal-memory.js";
import {createWorldCheckpoint,forkWorldCheckpoint} from "../src/living-world/world-checkpoints.js";
import {listResidentCalls} from "../src/living-world/communications.js";
const t=Date.parse("2026-12-07T12:00:00Z"),m=60000;
const initial=()=>createDecisionState({worldId:"w",playerId:"max",cityMs:t,residents:[{id:"a",locationId:"cafe"},{id:"b",locationId:"cafe"},{id:"c",locationId:"park"},{id:"d",locationId:"cafe",occupied:true}]});
const p=(s,type,extra={})=>({id:"act"+s.revision,worldId:s.worldId,actorId:"a",revision:s.revision,type,...extra});
const run=(s,type,extra={},at=t)=>applyWorldDecision(s,p(s,type,extra),at);
const ringing=()=>run(initial(),"start_call",{recipientId:"b"}).state;
const active=()=>{const s=ringing();return run(s,"accept_call",{actorId:"b",callId:"act0"}).state;};
test("call requires recipient acceptance and records completion separately",()=>{
 const s=ringing();assert.equal(s.calls.act0.status,"ringing");
 assert.equal(run(s,"accept_call",{callId:"act0"}).reason,"only_receiver_may_respond");
 const a=active();assert.equal(a.calls.act0.status,"active");
 const r=run(a,"end_call",{callId:"act0"},t+m);assert.equal(r.state.calls.act0.status,"completed");assert.equal(r.state.events.length,3);
});
test("third parties, occupied NPCs and player cannot participate in background calls",()=>{
 const s=initial();
 for(const recipientId of ["a","max","d","missing"])assert.equal(run(s,"start_call",{recipientId}).reason,"recipient_unavailable");
 assert.equal(run(ringing(),"accept_call",{actorId:"c",callId:"act0"}).reason,"not_call_participant");
 assert.equal(listResidentCalls(ringing(),"c",t).length,0);
});
test("decline, cancellation and timeout are distinct terminal states",()=>{
 const s=ringing();
 assert.equal(run(s,"decline_call",{actorId:"b",callId:"act0"}).state.calls.act0.status,"declined");
 assert.equal(run(s,"end_call",{callId:"act0"}).state.calls.act0.status,"cancelled");
 assert.equal(run(s,"accept_call",{actorId:"b",callId:"act0"},t+5*m).reason,"call_closed");
 assert.equal(listResidentCalls(s,"b",t+5*m)[0].status,"missed");
 assert.equal(run(s,"expire_call",{callId:"act0"},t+5*m).state.calls.act0.status,"missed");
 assert.equal(run(active(),"expire_call",{callId:"act0"},t+60*m).state.calls.act0.status,"timed_out");
});
test("active call blocks competing calls and movement until it ends",()=>{
 const s=active();
 assert.equal(run(s,"start_call",{actorId:"c",recipientId:"b"}).reason,"call_busy");
 assert.equal(run(s,"depart",{destinationId:"center"}).reason,"actor_on_call");
 assert.deepEqual(availableWorldDecisions(s,"b",t),[]);
 const end=run(s,"end_call",{callId:"act0"}).state;
 assert.equal(run(end,"depart",{destinationId:"center"}).ok,true);
});
test("call cannot start while a participant is travelling",()=>{
 const s=run(initial(),"depart",{destinationId:"center"}).state;
 assert.equal(run(s,"start_call",{recipientId:"b"}).reason,"in_transit");
});
test("notice referencing a shared meeting does not change the meeting status",()=>{
 const s=initial(),i=run(s,"invite",{guestId:"b",locationId:"cafe",activity:"coffee",startsAt:t+30*m,endsAt:t+90*m}).state;
 const notice=run(i,"send_notice",{recipientId:"b",topic:"meeting_update",meetingId:"act0"});
 assert.equal(notice.ok,true);assert.equal(notice.state.meetings.act0.status,"pending");
 assert.equal(run(i,"send_notice",{recipientId:"c",topic:"meeting_update",meetingId:"act0"}).reason,"meeting_scope");
 assert.equal(run(i,"send_notice",{recipientId:"b",topic:"unknown"}).reason,"unsupported_notice");
});
test("accepted meeting cannot be confirmed while a participant is on a call",()=>{
 const i=run(initial(),"invite",{guestId:"b",locationId:"cafe",activity:"coffee",startsAt:t+30*m,endsAt:t+90*m}).state;
 const a=run(i,"accept_invitation",{actorId:"b",meetingId:"act0"}).state;
 const c=run(a,"start_call",{actorId:"b",recipientId:"c"},t+29*m).state;
 const live=run(c,"accept_call",{actorId:"c",callId:"act2"},t+29*m).state;
 assert.equal(run(live,"confirm_meeting",{meetingId:"act0"},t+30*m).reason,"participant_on_call");
});
test("notice and call records share revision, idempotency, privacy and checkpoint history",async()=>{
 const store=createMemoryDecisionStore({worlds:[initial()],records:[]});
 const svc=createWorldDecisionService({storage:store,clock:()=>t});
 const req=p(initial(),"send_notice",{recipientId:"b",topic:"greeting"});
 assert.equal((await svc.execute("w",req)).ok,true);
 assert.equal((await svc.execute("w",req)).replayed,true);
 assert.equal((await svc.execute("w",{...req,topic:"check_in"})).reason,"action_id_conflict");
 const current=await store.read("w");
 await svc.execute("w",p(current,"start_call",{recipientId:"b"}));
 const reader=createPersonalMemoryReader({storage:store});
 assert.deepEqual((await reader.read("w","b")).episodes.map(e=>e.kind),["notice","call"]);
 assert.deepEqual((await reader.read("w","c")).episodes,[]);
 const cp=await createWorldCheckpoint({storage:store,worldId:"w",checkpointId:"cp"});
 const fork=createMemoryDecisionStore(forkWorldCheckpoint(cp,"alt").snapshot);
 const alt=createPersonalMemoryReader({storage:fork});
 assert.equal((await alt.read("alt","a")).episodes.length,2);
 assert.equal((await fork.read("alt")).calls.act1.status,"ringing");
});
test("old movement fingerprints remain unchanged for existing action retries",async()=>{
 const s=initial(),store=createMemoryDecisionStore({worlds:[s],records:[]}),svc=createWorldDecisionService({storage:store,clock:()=>t});
 await svc.execute("w",p(s,"wait"));
 assert.equal((await store.lookup("w","act0")).fingerprint,JSON.stringify(["w","a","wait",null,0,null,null,null,null,null,null]));
});
test("malformed call visibility does not grant outsiders a memory",async()=>{
 const s=initial(),store=createMemoryDecisionStore({worlds:[s],records:[]}),svc=createWorldDecisionService({storage:store,clock:()=>t});
 await svc.execute("w",p(s,"start_call",{recipientId:"b"}));
 const rows=store.snapshot().records;rows[0].event.knownBy=["a","c"];
 const reader=createPersonalMemoryReader({storage:{...store,readRecords:async()=>rows}});
 assert.deepEqual((await reader.read("w","c")).episodes,[]);
});
