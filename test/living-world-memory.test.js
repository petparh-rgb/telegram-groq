import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionState} from "../src/living-world/decision-engine.js";
import {createMemoryDecisionStore,createWorldDecisionService} from "../src/living-world/decision-store.js";
import {projectPersonalMemory,recallPersonalMemory,createPersonalMemoryReader} from "../src/living-world/personal-memory.js";
const t=Date.parse("2026-12-07T12:00:00Z"),m=60000;
const world=id=>createDecisionState({worldId:id,cityMs:t,playerId:"max",residents:[{id:"a",locationId:"cafe"},{id:"b",locationId:"cafe"},{id:"c",locationId:"park"}]});
const setup=()=>createMemoryDecisionStore({worlds:[world("w"),world("other")],records:[]});
async function act(store,id,actorId,type,extra={},at=t,worldId="w"){
 const s=await store.read(worldId),svc=createWorldDecisionService({storage:store,clock:()=>at});
 return svc.execute(worldId,{id,actorId,type,worldId,revision:s.revision,...extra});
}
const offer=(store)=>act(store,"offer","a","invite",{guestId:"b",locationId:"cafe",activity:"coffee",startsAt:t+30*m,endsAt:t+90*m});
const accept=store=>act(store,"yes","b","accept_invitation",{meetingId:"offer"});
const met=store=>act(store,"met","a","confirm_meeting",{meetingId:"offer"},t+30*m);
const read=(store,id="a",w="w")=>createPersonalMemoryReader({storage:store}).read(w,id);
test("only participants remember invitation and its response",async()=>{
 const s=setup();await offer(s);await accept(s);
 assert.deepEqual((await read(s,"a")).episodes.map(x=>x.status),["pending","accepted"]);
 assert.deepEqual((await read(s,"b")).episodes.map(x=>x.status),["pending","accepted"]);
 assert.deepEqual((await read(s,"c")).episodes,[]);
 assert.deepEqual((await read(s,"a")).experience,[]);
});
test("confirmed meeting adds experience, without inventing conversations or emotions",async()=>{
 const s=setup();await offer(s);await accept(s);await met(s);
 const a=await read(s);assert.deepEqual(a.experience,[{otherId:"b",confirmedMeetings:1,lastMeetingSourceId:"met"}]);
 assert.equal(a.facts.find(f=>f.key==="meeting:offer").value,"met");
 assert.equal(a.episodes.at(-1).sourceId,"met");assert.deepEqual((await read(s,"c")).experience,[]);
});
test("declined and expired invitations do not count as meetings",async()=>{
 const s=setup();await offer(s);await act(s,"no","b","decline_invitation",{meetingId:"offer"});
 assert.equal((await read(s)).facts[0].value,"declined");assert.deepEqual((await read(s)).experience,[]);
});
test("movement is remembered only by the moving resident and arrival updates latest fact",async()=>{
 const s=setup();await act(s,"depart","a","depart",{destinationId:"center"});
 assert.equal((await read(s)).facts[0].value,null);
 await act(s,"arrive","a","arrive",{destinationId:"center"},t+5*m);
 const a=await read(s);assert.equal(a.facts[0].value,"center");assert.equal(a.facts[0].sourceId,"arrive");
 assert.deepEqual((await read(s,"b")).episodes,[]);
});
test("uncommitted and rejected decisions do not become memories",async()=>{
 const s=setup();await offer(s);const r=await met(s);assert.equal(r.ok,false);
 assert.equal((await read(s)).episodes.length,1);assert.deepEqual((await read(s)).experience,[]);
});
test("memory reader rejects incomplete and foreign-world committed history",async()=>{
 const s=setup();await offer(s);
 await assert.rejects(read({...s,readRecords:async()=>[]}),/Incomplete/);
 const foreign=s.snapshot().records.map(r=>({...r,worldId:"other"}));
 await assert.rejects(read({...s,readRecords:async()=>foreign}),/Invalid committed/);
 assert.deepEqual((await read(s,"a","other")).episodes,[]);assert.deepEqual((await read(s,"max")).episodes,[]);
});
test("invalid visibility grants cannot leak another resident's invitation",async()=>{
 const s=setup();await offer(s);
 const records=s.snapshot().records;records[0].event.knownBy=["a","c"];
 const p=projectPersonalMemory({worldId:"w",actorId:"c",residentIds:["a","b","c"],records});
 assert.deepEqual(p.episodes,[]);
});
test("reconstruction after restart is deterministic and ignores rolling history eviction",async()=>{
 const s=setup();await offer(s);await accept(s);await met(s);
 for(let i=0;i<513;i++)await act(s,"wait"+i,"a","wait",{},t+30*m);
 const restored=createMemoryDecisionStore(s.snapshot());
 assert.equal((await restored.read("w")).events.length,512);
 assert.deepEqual(await read(restored),await read(s));
 assert.equal((await read(restored)).experience[0].confirmedMeetings,1);
});
test("recall is actor and world scoped, source-linked and bounded",async()=>{
 const s=setup();await offer(s);await accept(s);await met(s);
 const a=await read(s);
 assert.deepEqual(recallPersonalMemory(a,{worldId:"other",actorId:"a"}),[]);
 assert.deepEqual(recallPersonalMemory(a,{worldId:"w",actorId:"b"}),[]);
 const results=recallPersonalMemory(a,{worldId:"w",actorId:"a",query:"accepted",limit:1});
 assert.equal(results[0].sourceId,"yes");results[0].status="tampered";
 assert.equal(a.episodes[1].status,"accepted");
});
test("readRecords uses the requested committed revision prefix",async()=>{
 const s=setup();await offer(s);await accept(s);
 assert.equal((await s.readRecords("w",1)).length,1);assert.equal((await s.readRecords("other",2)).length,0);
});
