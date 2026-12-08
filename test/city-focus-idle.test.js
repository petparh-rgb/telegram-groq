import test from "node:test";
import assert from "node:assert/strict";
import {focusIdleExpired,CITY_FOCUS_IDLE_MS} from "../src/city-focus-idle.js";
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
