import test from "node:test";
import assert from "node:assert/strict";
import {focusIdleExpired,CITY_FOCUS_IDLE_MS,readFocusAcrossAccounts,canRunIdleTask} from "../src/city-focus-idle.js";
import {createCityClock,setCityClockPaused,cityTimeAt,cityFocusRequired} from "../src/city-clock.js";
const t=Date.parse("2026-12-07T08:00:00Z"),M=60000;
test("real-time idle closes only at ten minutes, independent of city clock",()=>{
 assert.equal(CITY_FOCUS_IDLE_MS,10*M);
 assert.equal(focusIdleExpired({now:t+10*M-1,activity:[t]}),false);
 assert.equal(focusIdleExpired({now:t+10*M,activity:[t]}),true);
 const frozen=setCityClockPaused(createCityClock(t),t,true);
 assert.equal(cityTimeAt(frozen,t+10*M).getTime(),t);
 const resumed=setCityClockPaused(frozen,t+10*M,false);
 assert.equal(cityTimeAt(resumed,t+10*M).getTime(),t);
 assert.equal(cityTimeAt(resumed,t+11*M).getTime(),t+4*M);
});
test("latest persisted message or resumed call restarts response window; busy generation never expires",()=>{
 assert.equal(focusIdleExpired({now:t+15*M,activity:[t,new Date(t+8*M).toISOString()]}),false);
 assert.equal(focusIdleExpired({now:t+18*M,activity:[t,t+8*M]}),true);
 assert.equal(focusIdleExpired({now:t+60*M,activity:[t],busy:true}),false);
});
test("uncertain timestamps fail closed and the city remains paused if another interaction is active",()=>{
 for(const activity of [[],[null],["invalid"],[t+1],[t,"invalid"]])assert.equal(focusIdleExpired({now:t,activity}),false);
 assert.equal(cityFocusRequired({activeCall:true,activeStory:false}),true);
 assert.equal(cityFocusRequired({activeCall:false,activeStory:true}),true);
 assert.equal(cityFocusRequired({activeCall:false,activeStory:false}),false);
});

test("focus checks independent accounts concurrently and skip calls for active stories",async()=>{
 let active=0,peak=0;const queried=[];
 const result=await readFocusAcrossAccounts([1,2,3,4],{
  readActiveStory:async id=>{active++;peak=Math.max(peak,active);try{await new Promise(r=>setImmediate(r));return id===2;}finally{active--;}},
  readCalls:async id=>{queried.push(id);return [];},isLiveCall:()=>false
 });
 assert.equal(result,true);assert.equal(peak,3);assert.deepEqual(queried.sort(),[1,3]);
});
test("focus requires every account to be confirmed idle before returning false",async()=>{
 const check=(readCalls)=>readFocusAcrossAccounts([1,2],{readActiveStory:async()=>null,readCalls,isLiveCall:c=>c.live});
 assert.equal(await check(async()=>[]),false);
 assert.equal(await check(async id=>id===2?[{live:true}]:[]),true);
 await assert.rejects(check(async id=>id===1?null:[]),/Unconfirmed city focus/);
 await assert.rejects(check(async()=>Array(100).fill({live:false})),/Unconfirmed city focus/);
 assert.equal(await check(async id=>id===1?null:[{live:true}]),true);
});

test("busy local work skips remote focus reads without caching idle authorization",async()=>{
 let busy=true,reads=0;
 const options={locallyBusy:()=>busy,readFocus:async()=>{reads++;return false;}};
 assert.equal(await canRunIdleTask(options),false);assert.equal(reads,0);
 busy=false;
 assert.equal(await canRunIdleTask(options),true);
 assert.equal(await canRunIdleTask(options),true);assert.equal(reads,2);
});
test("idle authorization rechecks local activity after remote I/O and fails closed on uncertain focus",async()=>{
 let busy=false;
 assert.equal(await canRunIdleTask({locallyBusy:()=>busy,readFocus:async()=>{busy=true;return false;}}),false);
 for(const focus of [true,null,undefined])assert.equal(await canRunIdleTask({locallyBusy:()=>false,readFocus:async()=>focus}),false);
 await assert.rejects(canRunIdleTask({locallyBusy:()=>false,readFocus:async()=>{throw Error("unavailable");}}),/unavailable/);
});
