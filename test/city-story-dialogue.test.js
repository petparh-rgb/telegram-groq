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
