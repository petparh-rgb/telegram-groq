import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionState} from "../src/living-world/decision-engine.js";
import {createWorldDecisionService,createMemoryDecisionStore} from "../src/living-world/decision-store.js";
const t=Date.parse("2026-12-07T12:00:00Z");
const world=id=>createDecisionState({worldId:id,cityMs:t,playerId:"max",residents:[{id:"a",locationId:"center"}]});
const setup=()=>createMemoryDecisionStore({worlds:[world("w"),world("other")],records:[]});
const request=(revision=0,extra={})=>({id:"a1",worldId:"w",actorId:"a",type:"wait",revision,...extra});
const service=storage=>createWorldDecisionService({storage,clock:()=>t});
test("atomic commit writes exactly one event and advances revision",async()=>{
 const storage=setup(),r=await service(storage).execute("w",request());
 assert.equal(r.ok,true);assert.equal(r.replayed,false);assert.equal((await storage.read("w")).revision,1);
 assert.equal(storage.snapshot().records.length,1);
});
test("retry after serialization and restart returns the original event",async()=>{
 const storage=setup(),first=await service(storage).execute("w",request());
 const restored=createMemoryDecisionStore(JSON.parse(JSON.stringify(storage.snapshot())));
 const retry=await service(restored).execute("w",request());
 assert.equal(retry.replayed,true);assert.deepEqual(retry.event,first.event);assert.equal((await restored.read("w")).revision,1);
});
test("durable action IDs survive rolling event history eviction",async()=>{
 const storage=setup(),svc=service(storage);
 for(let i=0;i<514;i++)assert.equal((await svc.execute("w",request(i,{id:"a"+(i+1)}))).ok,true);
 const restored=createMemoryDecisionStore(storage.snapshot());
 assert.equal((await restored.read("w")).events.length,512);
 assert.equal((await service(restored).execute("w",request())).replayed,true);
 assert.equal((await restored.read("w")).revision,514);
});
test("concurrent identical requests commit once",async()=>{
 const storage=setup(),svc=service(storage);
 const results=await Promise.all([svc.execute("w",request()),svc.execute("w",request())]);
 assert.equal(results.every(r=>r.ok),true);assert.equal(results.filter(r=>r.replayed).length,1);assert.equal(storage.snapshot().records.length,1);
});
test("competing actions using the same revision cannot both commit",async()=>{
 const storage=setup(),svc=service(storage);
 const results=await Promise.all([svc.execute("w",request()),svc.execute("w",request(0,{id:"a2"}))]);
 assert.equal(results.filter(r=>r.ok).length,1);assert.equal(results.filter(r=>r.reason==="stale_revision").length,1);
});
test("reuse of an ID for a different action is rejected",async()=>{
 const storage=setup(),svc=service(storage);await svc.execute("w",request());
 assert.equal((await svc.execute("w",request(0,{type:"depart",destinationId:"cafe"}))).reason,"action_id_conflict");
 assert.equal((await storage.read("w")).revision,1);
});
test("world scope is isolated and client time cannot move the server clock",async()=>{
 const storage=setup(),svc=service(storage);
 assert.equal((await svc.execute("other",request())).reason,"invalid_identity");
 const r=await svc.execute("w",request(0,{cityMs:t+99999999}));assert.equal(r.event.cityMs,t);
 assert.equal((await svc.execute("other",request(0,{worldId:"other"}))).ok,true);
 assert.equal(storage.snapshot().records.length,2);
});
test("storage snapshots and returned events cannot mutate persisted records",async()=>{
 const storage=setup(),r=await service(storage).execute("w",request());
 r.event.type="tampered";const snapshot=storage.snapshot();snapshot.worlds[0].revision=100;
 assert.equal((await storage.read("w")).revision,1);assert.equal((await storage.lookup("w","a1")).event.type,"wait");
});
test("failure before commit is not acknowledged and can be retried",async()=>{
 const storage=setup(),svc=service({...storage,commit:async()=>{throw Error("unavailable")}});
 await assert.rejects(svc.execute("w",request()),/unavailable/);assert.equal((await storage.read("w")).revision,0);
 assert.equal((await service(storage).execute("w",request())).ok,true);
});
test("lost acknowledgement after commit is recovered by the next execution",async()=>{
 const storage=setup(),svc=service({...storage,commit:async input=>{await storage.commit(input);throw Error("lost acknowledgement")}});
 await assert.rejects(svc.execute("w",request()),/lost acknowledgement/);
 assert.equal((await service(storage).execute("w",request())).replayed,true);assert.equal((await storage.read("w")).revision,1);
});
