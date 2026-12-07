import test from "node:test";
import assert from "node:assert/strict";
import {readParticipationLedger,loadHistoricalParticipants} from "../src/story-participation-reader.js";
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
