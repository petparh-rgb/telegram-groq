import test from "node:test";
import assert from "node:assert/strict";
import {initializeNewParticipation} from "../src/story-participation-bootstrap.js";
const s="12345678-1234-1234-1234-123456789abc",w="22345678-1234-1234-1234-123456789abc",a="32345678-1234-1234-1234-123456789abc";
const base={enabled:true,chatId:"123",worldId:w,storyId:s,characterIds:[a]};
test("new story bootstrap calls one scoped RPC only when enabled",async()=>{
 let n=0;
 const db=async(...args)=>{n++;assert.deepEqual(args,["rpc/bootstrap_new_story_participation",{},"POST",{p_chat_id:"123",p_world_id:w,p_story_id:s,p_expected_ids:[a]}]);return {ok:true,participants:1};};
 assert.deepEqual(await initializeNewParticipation({...base,db,enabled:false}),{ok:false,reason:"disabled"});
 assert.deepEqual(await initializeNewParticipation({...base,db,characterIds:[a,a]}),{ok:false,reason:"invalid_scope"});
 assert.equal(n,0);assert.deepEqual(await initializeNewParticipation({...base,db}),{ok:true});assert.equal(n,1);
});
test("unknown bootstrap outcome is never retried",async()=>{
 let n=0;const db=async()=>{n++;throw Error("transport");};
 assert.deepEqual(await initializeNewParticipation({...base,db}),{ok:false,reason:"unconfirmed"});assert.equal(n,1);
 assert.deepEqual(await initializeNewParticipation({...base,db:async()=>({ok:true,participants:2})}),{ok:false,reason:"unconfirmed"});
});
