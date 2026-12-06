import test from "node:test";
import assert from "node:assert/strict";
import {readStoryCursor,runMiniStoryTurn,validStoryCursor} from "../src/city-story-dialogue.js";
test("a stale transcript cannot repeat a stored turn, and blocked/foreign stories never generate",async()=>{
  let latest=null,processed=0,active=true,reason=null;
  const db=async(table,query)=>{assert.equal(table,"messages");assert.equal(query.story_id,"eq.s");return latest?[{id:latest}]:[];};
  const run=lastId=>runMiniStoryTurn({id:"s",lastId,message:"Привет",db,blocked:async()=>reason,loadActive:async()=>active?{id:"s"}:null,process:async()=>{processed++;latest="m1";return {ok:true};}});
  assert.equal((await run(null)).ok,true);
  assert.equal((await run(null)).ok,false);
  reason="Звонок";assert.equal((await run("m1")).ok,false);
  reason=null;active=false;assert.equal((await run("m1")).ok,false);
  assert.equal(processed,1);
  assert.equal(await readStoryCursor(db,"s"),"m1");
  assert.equal(validStoryCursor(undefined),false);
  assert.equal(validStoryCursor("bad cursor"),false);
});

test("pending Mini App turn blocks new messages and resumes original persisted text only",async()=>{
 const pending={id:101,content:"Original"};
 const calls=[];
 const run=(resumeId=null,lastId="102")=>runMiniStoryTurn({id:"s",lastId,message:"Untrusted replacement",db:async()=>[{id:"102"}],loadActive:async()=>({id:"s"}),blocked:async()=>null,loadPending:async()=>pending,resumeId,process:async(...args)=>{calls.push(args);return {ok:true};}});
 assert.equal((await run()).ok,false);
 assert.equal((await run("999")).ok,false);
 assert.equal((await run("101","100")).ok,false);
 assert.equal((await run("101")).ok,true);
 assert.equal(calls.length,1);
 assert.equal(calls[0][1],"Original");
 assert.equal(calls[0][2],pending);
});
