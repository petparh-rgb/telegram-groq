import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionState,applyWorldDecision} from "../src/living-world/decision-engine.js";
import {createMemoryDecisionStore,createWorldDecisionService} from "../src/living-world/decision-store.js";
import {planResidentDay,selectResidentPlans} from "../src/living-world/resident-planner.js";
import {createPersonalMemoryReader} from "../src/living-world/personal-memory.js";
import {createMemoryEditorialState,applyMemoryEdit} from "../src/living-world/memory-editor.js";
import {createWorldCheckpoint,forkWorldCheckpoint} from "../src/living-world/world-checkpoints.js";
const t=Date.parse("2026-12-07T00:00:00Z"),m=60000,h=60*m;
const noRoutine=()=>null;
const seed=(residents,worldId="w")=>createDecisionState({worldId,playerId:"max",cityMs:t,residents});
const make=state=>createMemoryDecisionStore({worlds:[state],records:[]});
async function act(store,actorId,type,extra={},at=t,worldId="w"){
 const s=await store.read(worldId);
 return createWorldDecisionService({storage:store,clock:()=>at}).execute(worldId,{id:"action"+s.revision,worldId,actorId,type,revision:s.revision,...extra});
}
test("24 virtual hours: 50 residents complete six scheduled public destination changes; restart preserves the journal",async()=>{
 const residents=Array.from({length:50},(_,i)=>({id:"p"+String(i).padStart(2,"0"),locationId:"cafe"}));
 let store=make(seed(residents));let executions=0;
 const completed=new Set(),perActor={};
 for(let block=0;block<6;block++){
  const destinationId=block%2===0?"office":"cafe";
  const profiles=residents.map(p=>({id:p.id,goals:[{id:"goal"+block,kind:"errand",destinationId,priority:80,expiresAt:t+(block+1)*4*h}]}));
  for(let tick=0;tick<48;tick++){
   const now=t+block*4*h+tick*5*m;
   const state=await store.read("w");
   const plans=selectResidentPlans(state,profiles,now,{routine:noRoutine,lastCommittedAt:perActor});
   assert.ok(plans.length<=6);
   for(const {actorId,plan} of plans){
    const fresh=await store.read("w");
    const again=planResidentDay(fresh,actorId,profiles.find(p=>p.id===actorId),now,{routine:noRoutine});
    assert.equal(again.status,"ready");
    assert.deepEqual(again.action,plan.action);
    const {type,...extra}=again.action;
    const r=await act(store,actorId,type,extra,now);
    assert.equal(r.ok,true,r.reason);executions++;perActor[actorId]=now;completed.add(actorId);
   }
  }
  const state=await store.read("w");
  assert.ok(Object.values(state.people).every(p=>p.locationId===destinationId&&p.journey===null),"all 50 arrive before block ends");
  if(block===2){
   const cp=await createWorldCheckpoint({storage:store,worldId:"w",checkpointId:"midday"});
   assert.equal(cp.records.length,executions);
   store=createMemoryDecisionStore(JSON.parse(JSON.stringify(store.snapshot())));
   assert.deepEqual(await store.read("w"),state);
  }
 }
 const state=await store.read("w");
 assert.equal(completed.size,50);assert.equal(executions,1200);assert.equal(state.revision,1200);
 const records=await store.readRecords("w",state.revision);
 assert.equal(records.length,1200);assert.equal(new Set(records.map(r=>r.actionId)).size,1200);assert.equal(state.events.length,512);
 const depart=new Map();
 for(const {event:e} of records){
  if(e.type==="depart"){assert.equal(depart.has(e.actorId),false);depart.set(e.actorId,e);}
  else if(e.type==="arrive"){const d=depart.get(e.actorId);assert.ok(d);assert.equal(e.locationId,d.toId);assert.ok(e.cityMs>=d.earliestArrivalAt);depart.delete(e.actorId);}
 }
 assert.equal(depart.size,0);
 const mem=await createPersonalMemoryReader({storage:store}).read("w","p00");
 assert.equal(mem.episodes.length,24);assert.equal(mem.facts[0].value,"cafe");
 console.log("LW-08 dry-run: 24h, 50 residents, 300 destination arrivals, 1200 committed actions, 0 rejected planned actions");
});
test("meeting, notice, call, memory editor and fork work through a single committed journal",async()=>{
 const store=make(seed([{id:"a",locationId:"cafe"},{id:"b",locationId:"cafe"},{id:"c",locationId:"park"}]));
 assert.ok((await act(store,"a","invite",{guestId:"b",locationId:"cafe",activity:"coffee",startsAt:t+30*m,endsAt:t+90*m})).ok);
 assert.ok((await act(store,"b","accept_invitation",{meetingId:"action0"})).ok);
 assert.ok((await act(store,"a","send_notice",{recipientId:"b",topic:"meeting_update",meetingId:"action0"})).ok);
 assert.ok((await act(store,"a","start_call",{recipientId:"b"})).ok);
 assert.ok((await act(store,"b","accept_call",{callId:"action3"})).ok);
 let s=await store.read("w");
 const profile={id:"a",goals:[{id:"g",kind:"work",destinationId:"office",priority:90,expiresAt:t+h}]};
 assert.equal(planResidentDay(s,"a",profile,t,{routine:noRoutine}).status,"on_call");
 assert.deepEqual(selectResidentPlans(s,[profile],t,{routine:noRoutine}),[]);
 assert.equal((await act(store,"a","confirm_meeting",{meetingId:"action0"},t+30*m)).reason,"actor_on_call");
 assert.equal((await act(store,"c","confirm_meeting",{meetingId:"action0"},t+30*m)).reason,"not_participant");
 assert.ok((await act(store,"b","end_call",{callId:"action3"},t+29*m)).ok);
 assert.ok((await act(store,"a","confirm_meeting",{meetingId:"action0"},t+30*m)).ok);
 const reader=createPersonalMemoryReader({storage:store});
 const mem=await reader.read("w","a");
 assert.deepEqual(mem.episodes.map(e=>e.kind),["social","social","notice","call","call","call","social"]);
 assert.equal(mem.experience[0].confirmedMeetings,1);
 assert.deepEqual((await reader.read("w","c")).episodes,[]);
 const ed=createMemoryEditorialState("w","a");
 const result=applyMemoryEdit(mem,ed,{worldId:"w",actorId:"a",expectedRevision:0,memoryRevision:mem.revision,type:"hide",sourceId:"action5"});
 assert.equal(result.ok,true);
 assert.equal((await reader.read("w","a",result.editorial)).facts.some(f=>f.key==="call:action3"),false);
 const cp=await createWorldCheckpoint({storage:store,worldId:"w",checkpointId:"done"});
 // Use the entire fork seed, not only its rolling state.
 const restored=createMemoryDecisionStore(forkWorldCheckpoint(cp,"alt").snapshot);
 assert.equal((await createPersonalMemoryReader({storage:restored}).read("alt","a")).experience[0].confirmedMeetings,1);
 assert.ok((await act(restored,"a","depart",{destinationId:"center"},t+31*m,"alt")).ok);
 assert.equal((await store.read("w")).people.a.locationId,"cafe");
 assert.equal((await restored.read("alt")).people.a.locationId,null);
});
test("planner excludes both participants during active call and returns them after hangup",()=>{
 let s=seed([{id:"a",locationId:"cafe"},{id:"b",locationId:"cafe"}]);
 const run=(type,extra={})=>{const r=applyWorldDecision(s,{id:"p"+s.revision,worldId:"w",actorId:"a",revision:s.revision,type,...extra},t);assert.ok(r.ok);s=r.state;};
 run("start_call",{recipientId:"b"});run("accept_call",{actorId:"b",callId:"p0"});
 const profiles=["a","b"].map(id=>({id,goals:[{id:"g",kind:"work",destinationId:"office",priority:80,expiresAt:t+h}]}));
 assert.deepEqual(selectResidentPlans(s,profiles,t,{routine:noRoutine}),[]);
 run("end_call",{callId:"p0"});
 assert.equal(selectResidentPlans(s,profiles,t,{routine:noRoutine}).length,2);
});
