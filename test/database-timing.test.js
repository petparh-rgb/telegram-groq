import test from "node:test";
import assert from "node:assert/strict";
import {observeDatabaseRequest} from "../src/database-timing.js";

test("database timing reports slow reads and preserves the exact result",async()=>{
 let t=0;const logs=[],result=[{secret:"never log"}];
 const value=await observeDatabaseRequest("characters","GET",async()=>{t=600;return result;},x=>logs.push(x),{now:()=>t});
 assert.equal(value,result);
 assert.deepEqual(logs,[{resource:"characters",operation:"GET",elapsedMs:600,ok:true}]);
});
test("fast successful reads do not emit logs",async()=>{
 let t=0;
 assert.equal(await observeDatabaseRequest("characters","GET",async()=>{t=499;return true;},()=>{throw Error("unexpected log")},{now:()=>t}),true);
});
test("errors propagate unchanged even when timing observer fails",async()=>{
 let t=0;const error=Error("private response"),logs=[];
 await assert.rejects(observeDatabaseRequest("bad?token=private","GET",async()=>{t=10;throw error;},x=>{logs.push(x);throw Error("observer")},{now:()=>t}),e=>e===error);
 assert.deepEqual(logs,[{resource:"other",operation:"GET",elapsedMs:10,ok:false}]);
});
