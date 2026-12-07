import test from "node:test";
import assert from "node:assert/strict";
import {executeSceneParticipation} from "../src/city-scene-participation-service.js";
const id="12345678-1234-1234-1234-123456789abc",worldId="22345678-1234-1234-1234-123456789abc",a="32345678-1234-1234-1234-123456789abc",b="42345678-1234-1234-1234-123456789abc";
const t=Date.parse("2026-12-07T12:00:00Z");
const seed=()=>({story:{id,chat_id:"123",world_id:worldId,adult_mode:false},chatId:"123",worldId,activeId:id,storyState:{active:true,occupiedIds:[a,b]},currentId:"cafe",world:{per_character:Object.fromEntries([a,b].map(id=>[id,{public_location_id:"cafe",public_location_at:new Date(t).toISOString()}]))},roster:[{id:a,name:"Алина",age:26},{id:b,name:"Марк",age:31}],ledger:new Map([a,b].map(id=>[id,[{source:"initial",joinedMessageId:null,leftMessageId:null}]])),currentCursor:"52",realMs:t+60000,blocked:false});
const request={id,locationId:"cafe",characterId:a,action:"leave",lastId:"52",expectedIds:[a,b]};
const result={ok:true,storyId:id,characterId:a,action:"leave",eventId:"53"};
test("only one atomic RPC after fresh validation, then refresh projection",async()=>{
 const order=[];
 const value=await executeSceneParticipation({enabled:true,request,loadSnapshot:async()=>{order.push("read");return seed();},db:async(...args)=>{order.push("rpc");assert.deepEqual(args,["rpc/transition_story_participation",{},"POST",{p_chat_id:"123",p_world_id:worldId,p_story_id:id,p_character_id:a,p_action:"leave",p_last_message_id:"52"}]);return [result];},onCommitted:async event=>{order.push("refresh");assert.equal(event.eventId,"53");}});
 assert.deepEqual(order,["read","rpc","refresh"]);assert.deepEqual(value,{ok:true,storyId:id,eventId:"53"});
});
test("disabled, stale or blocked actions never call the write RPC",async()=>{
 const forbidden=async()=>assert.fail("Unexpected RPC or refresh");
 const opts={enabled:true,request,db:forbidden,onCommitted:forbidden,loadSnapshot:async()=>seed()};
 assert.equal((await executeSceneParticipation({...opts,enabled:false,loadSnapshot:forbidden})).reason,"disabled");
 assert.equal((await executeSceneParticipation({...opts,request:{...request,lastId:"51"}})).reason,"history_changed");
 assert.equal((await executeSceneParticipation({...opts,request:{...request,locationId:"park"}})).reason,"story_changed");
 assert.equal((await executeSceneParticipation({...opts,loadSnapshot:async()=>({...seed(),blocked:true})})).reason,"story_unavailable");
});
test("unknown RPC outcome is not retried or reported as definitely rejected",async()=>{
 for(const raw of [null,[],[result,result],{...result,eventId:"bad"},{...result,characterId:b}]){
  let n=0;
  const value=await executeSceneParticipation({enabled:true,request,loadSnapshot:async()=>seed(),db:async()=>{n++;return raw;},onCommitted:async()=>assert.fail("Unexpected refresh")});
  assert.equal(n,1);assert.deepEqual(value,{ok:false,reason:"outcome_unknown",refreshRequired:true});
 }
 let n=0;
 const value=await executeSceneParticipation({enabled:true,request,loadSnapshot:async()=>seed(),db:async()=>{n++;throw Error("transport");},onCommitted:async()=>assert.fail("Unexpected refresh")});
 assert.equal(n,1);assert.equal(value.reason,"outcome_unknown");
});
test("committed operation remains successful even if cache refresh fails",async()=>{
 const opts={enabled:true,request,loadSnapshot:async()=>seed(),db:async()=>result,onCommitted:async()=>{throw Error("refresh");}};
 assert.deepEqual(await executeSceneParticipation(opts),{ok:true,storyId:id,eventId:"53",refreshRequired:true});
 assert.deepEqual(await executeSceneParticipation({...opts,db:async()=>({ok:false,code:"history_changed"})}),{ok:false,reason:"transition_rejected"});
});
