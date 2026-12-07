import test from "node:test";
import assert from "node:assert/strict";
import {loadResidentDiary,mergeResidentDiaryRows} from "../src/living-world/resident-diary.js";
const row=(id,known_by=["a"],extra={})=>({id,world_id:"w",event_key:"event-"+id,description:"Событие "+id,occurred_at:"2026-12-01T10:00:00Z",known_by,importance:4,participant_ids:known_by,...extra});
test("recent and important queries use exact resident knowledge and world scope",async()=>{
 const calls=[],recent=row("recent"),old=row("old",["a"],{occurred_at:"2026-01-01T10:00:00Z"}),foreign=row("foreign",["a"],{world_id:"other"}),unknown=row("unknown",["b"]);
 const db=async(table,params)=>{calls.push({table,params});return params.importance?[old,recent,foreign]:[recent,unknown];};
 const result=await loadResidentDiary(db,"w","a");
 assert.deepEqual(result.map(e=>e.id),["recent","old"]);
 assert.equal(calls.length,2);
 assert.ok(calls.every(c=>c.table==="bot_world_events"&&c.params.world_id==="eq.w"&&c.params.known_by==='cs.["a"]'));
 assert.equal(calls[1].params.importance,"gte.4");
 assert.deepEqual(await loadResidentDiary(db,"w","a,other"),[]);
});
test("duplicate replay is harmless and contradictory event identities are suppressed",()=>{
 const a=row("a"),conflict={...a,description:"Другое событие"},b=row("b");
 assert.deepEqual(mergeResidentDiaryRows([a,b],[a],{worldId:"w",actorId:"a"}),[a,b]);
 assert.deepEqual(mergeResidentDiaryRows([a,b],[conflict],{worldId:"w",actorId:"a"}),[b]);
 assert.deepEqual(mergeResidentDiaryRows([a],[b],{worldId:"w",actorId:"b"}),[]);
});
