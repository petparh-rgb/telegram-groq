import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionState,applyWorldDecision} from "../src/living-world/decision-engine.js";
import {createMemoryDecisionStore,createWorldDecisionService} from "../src/living-world/decision-store.js";
import {listResidentMeetings} from "../src/living-world/social-meetings.js";
const t=Date.parse("2026-12-07T12:00:00Z"),m=60000;
const initial=(different=false)=>createDecisionState({worldId:"w",playerId:"max",cityMs:t,residents:[{id:"a",locationId:"cafe"},{id:"b",locationId:different?"park":"cafe"},{id:"c",locationId:"cafe"},{id:"d",locationId:"cafe",occupied:true}]});
const invite=(s,extra={})=>({id:"invite1",worldId:"w",actorId:"a",revision:s.revision,type:"invite",guestId:"b",locationId:"cafe",activity:"coffee",startsAt:t+30*m,endsAt:t+90*m,...extra});
const respond=(s,type="accept_invitation",extra={})=>({id:"response"+s.revision,worldId:"w",actorId:"b",revision:s.revision,type,meetingId:"invite1",...extra});
const run=(s,p,at=t)=>applyWorldDecision(s,p,at);
const offered=(s=initial())=>run(s,invite(s)).state;
const accepted=(s=offered())=>run(s,respond(s)).state;
test("invitation is pending until the guest explicitly accepts",()=>{
 const s=offered();assert.equal(s.meetings.invite1.status,"pending");assert.equal(s.events[0].meetingStatus,"pending");
 assert.equal(run(s,respond(s,"accept_invitation",{actorId:"a"})).reason,"only_guest_may_respond");
 const a=accepted(s);assert.equal(a.meetings.invite1.status,"accepted");assert.equal(a.events.length,2);
});
test("guest can decline and either party may cancel an accepted plan",()=>{
 const s=offered(),d=run(s,respond(s,"decline_invitation"));assert.equal(d.state.meetings.invite1.status,"declined");
 for(const actorId of ["a","b"]){const a=accepted();assert.equal(run(a,respond(a,"cancel_invitation",{actorId})).state.meetings.invite1.status,"cancelled");}
});
test("third parties and player cannot act on invitations",()=>{
 const s=offered();assert.equal(run(s,respond(s,"accept_invitation",{actorId:"c"})).reason,"not_participant");
 for(const guestId of ["a","max","d","missing"])assert.equal(run(initial(),invite(initial(),{guestId})).reason,"guest_unavailable");
});
test("meeting confirmation needs acceptance, agreed time and exact co-presence",()=>{
 const s=offered();assert.equal(run(s,respond(s,"confirm_meeting"),t+30*m).reason,"meeting_not_due");
 const a=accepted(s);assert.equal(run(a,respond(a,"confirm_meeting"),t+29*m).reason,"meeting_not_due");
 const b=accepted(offered(initial(true)));assert.equal(run(b,respond(b,"confirm_meeting"),t+30*m).reason,"attendance_unconfirmed");
 const r=run(a,respond(a,"confirm_meeting"),t+30*m);assert.equal(r.ok,true);assert.equal(r.state.meetings.invite1.status,"met");assert.deepEqual(r.event.knownBy,["a","b"]);
 assert.equal(run(r.state,respond(r.state,"confirm_meeting"),t+31*m).ok,false);
});
test("expired invitations cannot be accepted and are not confirmed attendance",()=>{
 const s=offered();assert.equal(run(s,respond(s),t+30*m).reason,"invitation_closed");
 assert.equal(listResidentMeetings(s,"b",t+30*m)[0].status,"expired");
 assert.equal(run(s,respond(s,"expire_invitation"),t+30*m).state.meetings.invite1.status,"expired");
});
test("overlapping accepted commitments are rejected",()=>{
 const s=accepted();assert.equal(run(s,invite(s,{id:"other",actorId:"c",guestId:"b"})).reason,"schedule_conflict");
 const n=run(s,invite(s,{id:"later",actorId:"c",guestId:"b",startsAt:t+90*m,endsAt:t+150*m}));
 assert.equal(n.ok,true);
});
test("invalid meeting locations, activities and time windows fail closed",()=>{
 const s=initial();
 for(const patch of [{locationId:"home"},{locationId:"cafe",activity:"walk"},{locationId:"toString"}])assert.equal(run(s,invite(s,patch)).reason,"invalid_meeting_location");
 for(const patch of [{startsAt:t},{endsAt:t+31*m},{endsAt:t+25*60*m}])assert.equal(run(s,invite(s,patch)).reason,"invalid_meeting_time");
});
test("inbox is scoped to participants and duplicate pending plans are rejected",()=>{
 const s=offered();assert.equal(listResidentMeetings(s,"c",t).length,0);assert.equal(listResidentMeetings(s,"b",t).length,1);
 assert.equal(run(s,invite(s,{id:"reverse",actorId:"b",guestId:"a",startsAt:t+100*m,endsAt:t+150*m})).reason,"invitation_already_pending");
});
test("meeting actions use the same durable fingerprint and revision contract",async()=>{
 const s=initial(),store=createMemoryDecisionStore({worlds:[s],records:[]}),svc=createWorldDecisionService({storage:store,clock:()=>t});
 const p=invite(s);assert.equal((await svc.execute("w",p)).ok,true);
 assert.equal((await svc.execute("w",p)).replayed,true);
 assert.equal((await svc.execute("w",{...p,startsAt:p.startsAt+m})).reason,"action_id_conflict");
 const a=await store.read("w");assert.equal((await svc.execute("w",respond(a))).ok,true);
 const restored=createMemoryDecisionStore(store.snapshot());assert.equal((await restored.read("w")).meetings.invite1.status,"accepted");
});
test("in-transit or occupied residents cannot confirm a meeting",()=>{
 const s=accepted(),d=run(s,{id:"leave",worldId:"w",actorId:"a",revision:s.revision,type:"depart",destinationId:"center"});
 assert.equal(d.ok,true);assert.equal(run(d.state,respond(d.state,"confirm_meeting"),t+30*m).reason,"attendance_unconfirmed");
});
