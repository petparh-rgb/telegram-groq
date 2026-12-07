import test from "node:test";
import assert from "node:assert/strict";
import {prepareSceneParticipation} from "../src/city-scene-participation.js";
const storyId="12345678-1234-1234-1234-123456789abc",worldId="22345678-1234-1234-1234-123456789abc",a="32345678-1234-1234-1234-123456789abc",b="42345678-1234-1234-1234-123456789abc",c="52345678-1234-1234-1234-123456789abc";
const t=Date.parse("2026-12-07T12:00:00Z"),at=new Date(t).toISOString();
const initial=leftMessageId=>[{source:"initial",joinedMessageId:null,leftMessageId}];
const seed=()=>({story:{id:storyId,chat_id:"123",world_id:worldId,adult_mode:false},chatId:"123",worldId,activeId:storyId,storyState:{active:true,occupiedIds:[a,b]},currentId:"cafe",world:{per_character:Object.fromEntries([a,b,c].map(id=>[id,{public_location_id:"cafe",public_location_at:at}]))},roster:[{id:a,name:"Алина",age:26},{id:b,name:"Марк",age:31},{id:c,name:"Анна",age:27}],ledger:new Map([[a,initial(null)],[b,initial(null)],[c,initial("31")]]),characterId:a,action:"leave",lastId:"52",currentCursor:"52",expectedIds:[a,b],realMs:t+60000,blocked:false});
test("leave and return prepare scoped RPC only, preserving original state",()=>{
 const input=seed(),snapshot=JSON.stringify({...input,ledger:[...input.ledger]});
 const result=prepareSceneParticipation(input);
 assert.deepEqual(result,{ok:true,rpcArgs:{p_chat_id:"123",p_world_id:worldId,p_story_id:storyId,p_character_id:a,p_action:"leave",p_last_message_id:"52"}});
 assert.equal(JSON.stringify({...input,ledger:[...input.ledger]}),snapshot);
 assert.equal(prepareSceneParticipation({...input,characterId:c,action:"return"}).rpcArgs.p_character_id,c);
});
test("no last participant departure, replayed departure or invalid return",()=>{
 const input=seed();
 assert.equal(prepareSceneParticipation({...input,characterId:c}).reason,"not_active");
 assert.equal(prepareSceneParticipation({...input,action:"return"}).reason,"already_active");
 input.ledger.delete(c);
 assert.equal(prepareSceneParticipation({...input,characterId:c,action:"return"}).reason,"not_previous_participant");
 input.storyState.occupiedIds=[a];input.expectedIds=[a];input.ledger.set(b,initial("31"));
 assert.equal(prepareSceneParticipation(input).reason,"last_participant");
});
test("stale cursor, unsafe integer, unexpected roster, unknown ledger and blocked scene fail closed",()=>{
 for(const patch of [{currentCursor:"53"},{lastId:"0",currentCursor:"0"},{lastId:"9223372036854775808",currentCursor:"9223372036854775808"},{expectedIds:[a,a]},{ledger:null},{ledger:new Map([[a,initial(null)]])},{blocked:true},{blocked:undefined},{worldId:"different"},{story:{...seed().story,adult_mode:true}},{world:{...seed().world,pending_incoming_call:{}}}]){
  assert.equal(prepareSceneParticipation({...seed(),...patch}).ok,false);
 }
});
test("return requires fresh exact public presence for the returning character and entire group",()=>{
 for(const id of [a,b,c])for(const patch of [{public_location_id:"park"},{public_location_at:new Date(t-7200001).toISOString()},{private_zone_id:"homehall"},{living_world_trip_id:"lw-1"}]){
  const input=seed();Object.assign(input.world.per_character[id],patch);
  assert.equal(prepareSceneParticipation({...input,action:"return",characterId:c}).reason,"presence_unconfirmed");
 }
 const input=seed();input.roster.push(input.roster[0]);
 assert.equal(prepareSceneParticipation(input).reason,"roster_unavailable");
});
