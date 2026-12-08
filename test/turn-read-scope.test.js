import test from "node:test";
import assert from "node:assert/strict";
import {createTurnReadScope} from "../src/turn-read-scope.js";
test("parallel and sequential shared reads within one scope query only once",async()=>{
 const read=createTurnReadScope();let calls=0;
 const loader=async()=>{calls++;return [{id:"1",name:"София"}];};
 const [a,b]=await Promise.all([read("roster",loader),read("roster",loader)]);
 assert.equal(calls,1);a[0].name="changed";assert.equal(b[0].name,"София");
 assert.equal((await read("roster",loader))[0].name,"София");
 assert.equal(calls,1);
});
test("scope is fresh across batches, distinct keys never share results",async()=>{
 const one=createTurnReadScope(),two=createTurnReadScope();
 assert.equal(await one("settings:1",async()=>1),1);
 assert.equal(await one("settings:2",async()=>2),2);
 assert.equal(await two("settings:1",async()=>3),3);
});
test("a failed shared load fails closed and is retried rather than cached",async()=>{
 const read=createTurnReadScope();let calls=0;
 const loader=async()=>{if(++calls===1)throw new Error("unavailable");return {enabled:true};};
 const results=await Promise.allSettled([read("settings",loader),read("settings",loader)]);
 assert.equal(calls,1);assert.ok(results.every(x=>x.status==="rejected"));
 assert.deepEqual(await read("settings",loader),{enabled:true});assert.equal(calls,2);
});
