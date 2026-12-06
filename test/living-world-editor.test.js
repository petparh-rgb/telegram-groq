import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionState} from "../src/living-world/decision-engine.js";
import {createMemoryDecisionStore,createWorldDecisionService} from "../src/living-world/decision-store.js";
import {createPersonalMemoryReader,recallPersonalMemory} from "../src/living-world/personal-memory.js";
import {createMemoryEditorialState,applyMemoryEdit} from "../src/living-world/memory-editor.js";
import {createWorldCheckpoint,forkWorldCheckpoint} from "../src/living-world/world-checkpoints.js";
const t=Date.parse("2026-12-07T12:00:00Z"),m=60000;
const initial=()=>createDecisionState({worldId:"w",playerId:"max",cityMs:t,residents:[{id:"a",locationId:"cafe"},{id:"b",locationId:"cafe"},{id:"c",locationId:"park"}]});
const setup=()=>createMemoryDecisionStore({worlds:[initial()],records:[]});
async function act(store,id,actorId,type,extra={},at=t,worldId="w"){
 const state=await store.read(worldId);
 return createWorldDecisionService({storage:store,clock:()=>at}).execute(worldId,{id,actorId,type,worldId,revision:state.revision,...extra});
}
const offer=s=>act(s,"offer","a","invite",{guestId:"b",locationId:"cafe",activity:"coffee",startsAt:t+30*m,endsAt:t+90*m});
const accept=s=>act(s,"yes","b","accept_invitation",{meetingId:"offer"});
const met=s=>act(s,"met","a","confirm_meeting",{meetingId:"offer"},t+30*m);
const read=(s,id="a",editorial=null,w="w")=>createPersonalMemoryReader({storage:s}).read(w,id,editorial);
const edit=(mem,ed,type,sourceId,extra={})=>applyMemoryEdit(mem,ed,{worldId:mem.worldId,actorId:mem.actorId,expectedRevision:ed.revision,memoryRevision:mem.revision,type,sourceId,...extra});
const capture=s=>createWorldCheckpoint({storage:s,worldId:"w",checkpointId:"cp1"});
test("pin prioritizes a sourced memory over query relevance without changing its evidence",async()=>{
 const s=setup();await offer(s);await accept(s);const mem=await read(s);
 const result=edit(mem,createMemoryEditorialState("w","a"),"pin","offer");
 assert.equal(result.ok,true);const view=await read(s,"a",result.editorial);
 assert.equal(recallPersonalMemory(view,{worldId:"w",actorId:"a",query:"accepted",limit:1})[0].sourceId,"offer");
 assert.equal((await read(s)).episodes[0].pinned,undefined);
 assert.equal(s.snapshot().records.length,2);
});
test("hide removes episode, dependent current fact and meeting count without reviving prior status",async()=>{
 const s=setup();await offer(s);await accept(s);await met(s);
 const mem=await read(s),r=edit(mem,createMemoryEditorialState("w","a"),"hide","met");
 const view=await read(s,"a",r.editorial);
 assert.equal(view.episodes.some(e=>e.sourceId==="met"),false);
 assert.equal(view.facts.some(f=>f.key==="meeting:offer"),false);
 assert.deepEqual(view.experience,[]);
 assert.equal((await read(s,"b")).experience[0].confirmedMeetings,1);
 assert.equal((await s.read("w")).meetings.offer.status,"met");
 const restore=edit(mem,r.editorial,"restore","met");
 assert.deepEqual(await read(s,"a",restore.editorial),mem);
});
test("hidden current location does not revive earlier superseded location",async()=>{
 const s=setup();await act(s,"depart","a","depart",{destinationId:"center"});await act(s,"arrive","a","arrive",{destinationId:"center"},t+5*m);
 const mem=await read(s),r=edit(mem,createMemoryEditorialState("w","a"),"hide","arrive");
 assert.equal((await read(s,"a",r.editorial)).facts.some(f=>f.key==="last_position"),false);
});
test("wrong actor, world, stale revision and invented source cannot be edited",async()=>{
 const s=setup();await offer(s);const mem=await read(s),ed=createMemoryEditorialState("w","a");
 for(const [patch,reason] of [[{actorId:"b"},"wrong_scope"],[{worldId:"other"},"wrong_scope"],[{expectedRevision:1},"stale_revision"],[{memoryRevision:0},"stale_revision"]]){
  assert.equal(edit(mem,ed,"pin","offer",patch).reason,reason);
 }
 assert.equal(edit(mem,ed,"pin","fake").reason,"unknown_memory_source");
 await assert.rejects(read(s,"b",ed),/Invalid editorial scope/);
});
test("pinned record can be unpinned; a hidden record must be restored before pinning",async()=>{
 const s=setup();await offer(s);const mem=await read(s),ed=createMemoryEditorialState("w","a");
 const pin=edit(mem,ed,"pin","offer").editorial;
 assert.deepEqual(edit(mem,pin,"unpin","offer").editorial.entries,[]);
 const hidden=edit(mem,pin,"hide","offer").editorial;
 assert.equal(edit(mem,hidden,"pin","offer").reason,"restore_first");
});
test("checkpoint preserves historical state and a fork cannot mutate its parent",async()=>{
 const s=setup();await offer(s);const cp=await capture(s);await accept(s);
 const fork=forkWorldCheckpoint(cp,"alternate"),other=createMemoryDecisionStore(fork.snapshot);
 assert.equal(fork.lineage.sourceRevision,1);assert.equal((await other.read("alternate")).meetings.offer.status,"pending");
 await act(other,"no","b","decline_invitation",{meetingId:"offer"},t,"alternate");
 assert.equal((await s.read("w")).meetings.offer.status,"accepted");
 assert.equal((await other.read("alternate")).meetings.offer.status,"declined");
 assert.equal(cp.state.meetings.offer.status,"pending");
});
test("fork keeps inherited memory and idempotency but remaps world scope",async()=>{
 const s=setup();await offer(s);await accept(s);await met(s);const cp=await capture(s);
 const other=createMemoryDecisionStore(forkWorldCheckpoint(cp,"alt").snapshot);
 const mem=await read(other,"a",null,"alt");assert.equal(mem.experience[0].confirmedMeetings,1);
 assert.equal(mem.worldId,"alt");assert.deepEqual((await read(other,"a",null,"w")).episodes,[]);
 const svc=createWorldDecisionService({storage:other,clock:()=>t+30*m});
 const result=await svc.execute("alt",{id:"offer",actorId:"a",worldId:"alt",type:"invite",revision:0,guestId:"b",locationId:"cafe",activity:"coffee",startsAt:t+30*m,endsAt:t+90*m});
 assert.equal(result.replayed,true);assert.equal(result.event.worldId,"alt");assert.equal((await other.read("alt")).revision,3);
});
test("checkpoint refuses incomplete history and tampered content",async()=>{
 const s=setup();await offer(s);
 await assert.rejects(capture({...s,readRecords:async()=>[]}),/Incomplete/);
 const cp=await capture(s);cp.state.cityMs+=1;
 assert.throws(()=>forkWorldCheckpoint(cp,"alt"),/checksum/);
});
test("empty checkpoint forks safely and rejects using the original world ID",async()=>{
 const cp=await capture(setup());assert.throws(()=>forkWorldCheckpoint(cp,"w"),/Invalid fork/);
 const fork=forkWorldCheckpoint(cp,"empty");assert.equal(fork.snapshot.worlds[0].revision,0);assert.deepEqual(fork.snapshot.records,[]);
});
test("pin survives rolling episode cap while hidden evidence remains excluded",async()=>{
 const s=setup();await act(s,"first","a","depart",{destinationId:"center"});await act(s,"arrive0","a","arrive",{destinationId:"center"},t+5*m);
 const early=await read(s);const ed=edit(early,createMemoryEditorialState("w","a"),"pin","first").editorial;
 let at=t+5*m,loc="center";
 for(let i=0;i<102;i++){const next=loc==="center"?"cafe":"center";await act(s,"d"+i,"a","depart",{destinationId:next},at);at+=5*m;await act(s,"r"+i,"a","arrive",{destinationId:next},at);loc=next;}
 assert.equal((await read(s)).episodes.some(e=>e.sourceId==="first"),false);
 const view=await read(s,"a",ed);assert.equal(view.episodes.length,200);assert.equal(view.episodes.find(e=>e.sourceId==="first").pinned,true);
});
