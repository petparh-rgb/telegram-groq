import test from "node:test";
import assert from "node:assert/strict";
import {prepareSceneTravelCommit} from "../src/city-scene-travel-commit.js";
const id="12345678-1234-1234-1234-123456789abc",worldId="22345678-1234-1234-1234-123456789abc",a="32345678-1234-1234-1234-123456789abc",b="42345678-1234-1234-1234-123456789abc";
const t=Date.parse("2026-12-07T12:00:00Z"),at=new Date(t).toISOString();
const seed=()=>({story:{id,chat_id:"123",world_id:worldId,adult_mode:false},chatId:"123",worldId,activeId:id,storyState:{active:true,occupiedIds:[a,b]},currentId:"cafe",to:"center",world:{per_character:{[a]:{public_location_id:"cafe",public_location_at:at,private_notes:"preserve"},[b]:{public_location_id:"cafe",public_location_at:at}}},roster:[{id:a,name:"Алина",age:26},{id:b,name:"Марк",age:31}],confirmedIds:[a,b],lastId:"52",currentCursor:"52",realMs:t+60000,cityMs:t});
test("confirmed co-located group can prepare one public transition without replacing story or history",()=>{
 const input=seed(),snapshot=JSON.stringify(input),result=prepareSceneTravelCommit(input);
 assert.equal(result.ok,true);assert.equal(result.storyId,id);assert.equal(result.to,"center");
 assert.deepEqual(result.confirmedIds,[a,b]);
 assert.equal(result.changes[a].public_location_id,"center");
 assert.equal(result.changes[b].public_location_id,"center");
 assert.equal(result.event.source,"author_confirmed");
 assert.equal(JSON.stringify(input),snapshot);
 assert.ok(!JSON.stringify(result).includes("private_notes"));
});
test("story membership is not agreement and the whole roster must be confirmed explicitly",()=>{
 for(const confirmedIds of [[],[a],[a,a],[a,"different"]])assert.equal(prepareSceneTravelCommit({...seed(),confirmedIds}).reason,"participants_unconfirmed");
});
test("cannot move a participant from a stale or different position or private room",()=>{
 for(const patch of [{public_location_id:"park"},{public_location_at:new Date(t-7200001).toISOString()},{private_zone_id:"homehall"},{living_world_trip_id:"lw-1"}]){
  const input=seed();Object.assign(input.world.per_character[b],patch);
  assert.equal(prepareSceneTravelCommit(input).reason,"presence_unconfirmed");
 }
});
test("cross-world, stale history, invalid route and occupied state reject the operation",()=>{
 for(const patch of [{worldId:"different"},{currentCursor:"53"},{to:"mall"},{to:"home"},{blocked:true},{story:{...seed().story,adult_mode:true}},{world:{...seed().world,pending_incoming_call:{}}}]){
  assert.equal(prepareSceneTravelCommit({...seed(),...patch}).ok,false);
 }
});
