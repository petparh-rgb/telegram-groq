import test from "node:test";
import assert from "node:assert/strict";
import {createCityClock,readCityClock,cityTimeAt,setCityClockPaused,skipCityClock,cityClockPending,citySimulationWindow,cityFocusRequired} from "../src/city-clock.js";
const H=3600000,t=Date.parse("2026-12-07T08:00:00Z");
test("a scene freezes virtual time over real hours, including process restart",()=>{
 const clock=createCityClock(t),frozen=setCityClockPaused(clock,t+H/4,true);
 assert.equal(cityTimeAt(frozen,t+H/4).getTime(),t+H);
 const restored=readCityClock(JSON.parse(JSON.stringify(frozen)));
 assert.equal(restored.paused,true);
 assert.equal(cityTimeAt(restored,t+10*H).getTime(),t+H);
 assert.equal(skipCityClock(restored,t+10*H,3,0),null);
 assert.equal(restored.revision,clock.revision);
 assert.equal(cityClockPending({city_clock:restored,city_clock_processed_revision:0}),false);
});
test("resume does not jump or replay elapsed real hours; future time advances at original rate",()=>{
 const frozen=setCityClockPaused(createCityClock(t),t,true);
 const next=setCityClockPaused(frozen,t+5*H,false);
 assert.equal(cityTimeAt(next,t+5*H).getTime(),t);
 assert.equal(cityTimeAt(next,t+5*H+H/4).getTime(),t+H);
 const w=citySimulationWindow({city_clock:next,city_clock_checkpoint_ms:t},t,t+5*H+H/4);
 assert.equal(w.elapsedHours,1);
 assert.deepEqual(setCityClockPaused(next,t+6*H,false),next);
});
test("overlapping scene and call keep one pause; a held or completed call alone need not freeze",()=>{
 assert.equal(cityFocusRequired({activeStory:true,activeCall:true}),true);
 assert.equal(cityFocusRequired({activeStory:true,activeCall:false}),true);
 assert.equal(cityFocusRequired({activeStory:false,activeCall:true}),true);
 assert.equal(cityFocusRequired({transition:true}),true);
 assert.equal(cityFocusRequired({activeStory:false,activeCall:false}),false);
 const first=setCityClockPaused(createCityClock(t),t,true);
 assert.deepEqual(setCityClockPaused(first,t+H,true),first);
 assert.equal(cityTimeAt(setCityClockPaused(first,t+2*H,false),t+2*H).getTime(),t);
});
test("focus pause does not consume an outstanding manual skip revision",()=>{
 const skipped=skipCityClock(createCityClock(t),t,3,0);
 const frozen=setCityClockPaused(skipped,t,true);
 assert.equal(frozen.revision,1);
 assert.equal(cityClockPending({city_clock:frozen,city_clock_processed_revision:0}),true);
 assert.equal(cityTimeAt(frozen,t+H).getTime(),t+3*H);
 assert.equal(setCityClockPaused(frozen,t-1,false),null);
 assert.equal(readCityClock({...frozen,paused:"true"}),null);
});
