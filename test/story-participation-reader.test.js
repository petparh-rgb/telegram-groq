import test from "node:test";
import assert from "node:assert/strict";
import {readParticipationLedger,loadHistoricalParticipants,readParticipationForStory} from "../src/story-participation-reader.js";
const rows=[{story_id:"s",character_id:"a",source:"initial",joinedMessageId:null,leftMessageId:"10"},{story_id:"s",character_id:"b",source:"invited",joinedMessageId:"2",leftMessageId:null}];
test("historical participation reader preserves departed identities without adding active members",async()=>{
 const ledger=await readParticipationLedger(async(table,params)=>{assert.equal(table,"story_participation_intervals");assert.equal(params.story_id,"eq.s");return rows;},"s",["b"]);
 const active=[{id:"b",name:"Марк"}];
 const historical=await loadHistoricalParticipants({ledger,activeCharacters:active,loadCharacters:async ids=>{assert.deepEqual(ids,["a"]);return [{id:"a",name:"Анна"}];}});
 assert.deepEqual(historical.map(c=>c.id),["a","b"]);assert.equal(active.length,1);
});
test("partial ledger and foreign history never grant unrestricted context",async()=>{
 assert.equal(await readParticipationLedger(async()=>[],"s",["b"]),null);
 for(const input of [[...rows,{...rows[1],story_id:"foreign"}],[rows[0]],[rows[1],{...rows[1],character_id:"c"}],null]){
  await assert.rejects(readParticipationLedger(async()=>input,"s",["b"]));
 }
 await assert.rejects(readParticipationLedger(async()=>rows,"s",["a","b"]),/roster mismatch/);
});

test("historical identity lookup requires exactly one row per missing ID",async()=>{
 const ledger=new Map([["a",[]],["b",[]],["c",[]]]);
 const active=[{id:"c",name:"Марк"}];
 const a={id:"a",name:"Анна"}, b={id:"b",name:"Илья"};
 for(const invalid of [[a,a],[a,null],[a,{}],[a,{id:""}],[a,{id:"foreign"}],[a],[a,b,b],null]){
  await assert.rejects(loadHistoricalParticipants({ledger,activeCharacters:active,loadCharacters:async()=>invalid}),/Historical identities unavailable/);
 }
 const historical=await loadHistoricalParticipants({ledger,activeCharacters:active,loadCharacters:async ids=>{
  assert.deepEqual(ids,["a","b"]);return [b,a];
 }});
 assert.deepEqual(historical,[a,b,active[0]]);
 assert.deepEqual(active,[{id:"c",name:"Марк"}]);
});

test("managed participation remains readable after feature rollback and never falls back to legacy",async()=>{
 const db=(marker,ledger=rows)=>async table=>table==="stories"?[{id:"s",participation_managed:marker}]:ledger;
 assert.equal(await readParticipationForStory(db(undefined),"s",["b"]),null);
 assert.equal(await readParticipationForStory(db(false),"s",["b"]),null);
 const managed=await readParticipationForStory(db(true),"s",["b"],{enabled:false});
 assert.ok(managed.has("a"));
 await assert.rejects(readParticipationForStory(db(true,[]),"s",["b"]),/ledger missing/);
 await assert.rejects(readParticipationForStory(db(false),"s",["b"],{enabled:true}),/marker missing/);
 await assert.rejects(readParticipationForStory(async()=>[{id:"foreign"}],"s",["b"]),/story unavailable/);
 await assert.rejects(readParticipationForStory(async()=>{throw Error("network");},"s",["b"]),/network/);
});
