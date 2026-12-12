import test from "node:test";
import assert from "node:assert/strict";
import {createCityClock,readCityClock,cityTimeAt,skipCityClock,elapsedCityHours,CITY_SKIP_HOURS} from "../src/city-clock.js";
const H=3600000;
const t=Date.parse("2026-12-06T08:00:00Z");
test("activation preserves city time and six real hours equal one city day",()=>{
  const clock=createCityClock(t);
  assert.equal(cityTimeAt(clock,t).getTime(),t);
  assert.equal(cityTimeAt(clock,t+H/4).getTime(),t+H);
  assert.equal(cityTimeAt(clock,t+6*H).getTime(),t+24*H);
  assert.equal(cityTimeAt(clock,t-H).getTime(),t);
  assert.equal(cityTimeAt(null,t).getTime(),t);
});
test("forward skip is persistent, retains rate, and rejects duplicate revisions",()=>{
  const original=createCityClock(t);
  const skipped=skipCityClock(original,t+H,6,0);
  assert.equal(cityTimeAt(skipped,t+H).getTime(),t+10*H);
  assert.equal(cityTimeAt(JSON.parse(JSON.stringify(skipped)),t+2*H).getTime(),t+14*H);
  assert.equal(skipCityClock(skipped,t+H,6,0),null);
  const next=skipCityClock(skipped,t+2*H,3,1);
  assert.equal(cityTimeAt(next,t+2*H).getTime(),t+17*H);
  assert.equal(elapsedCityHours(t,t+17*H),17);
  assert.equal(original.revision,0);
});
test("clock rejects backward, malformed, unsupported and stale changes",()=>{
  const clock=createCityClock(t);
  for(const hours of [-1,0,2,24,"6",NaN])assert.equal(skipCityClock(clock,t,hours,0),null);
  for(const hours of CITY_SKIP_HOURS)assert.equal(cityTimeAt(skipCityClock(clock,t,hours,0),t).getTime(),t+hours*H);
  assert.equal(skipCityClock(clock,t-1,1,0),null);
  assert.equal(readCityClock({...clock,rate:0}),null);
  assert.equal(readCityClock({...clock,revision:-1}),null);
  assert.equal(elapsedCityHours(t+H,t),null);
});

test("virtual intervals and event storage do not move real timestamps into the future",async()=>{
  const {citySimulationWindow,eventRealTime,eventCityTime,cityClockPending}=await import("../src/city-clock.js");
  const original=createCityClock(t),clock=skipCityClock(original,t+H/4,6,0);
  const state={city_clock:clock,city_clock_checkpoint_ms:t,city_clock_processed_revision:0};
  const w=citySimulationWindow(state,t,t+H/4);
  assert.equal(w.elapsedHours,7);
  assert.equal(w.cityEnd,t+7*H);
  assert.equal(eventRealTime(w,7).getTime(),t);
  assert.equal(eventRealTime(w,0).getTime(),t+H/4);
  assert.equal(eventCityTime(w,t+H/4).getTime(),t+7*H);
  assert.equal(cityClockPending(state),true);
  assert.equal(cityClockPending({...state,city_clock_processed_revision:1}),false);
});

test("rate switching re-anchors without a jump or revision, then keeps twelve-times pace",async()=>{
 const {setCityClockRate,setCityClockPaused}=await import("../src/city-clock.js");
 const original=createCityClock(t,t+2*H);
 const real=t+10_000, before=cityTimeAt(original,real).getTime();
 const fast=setCityClockRate(original,real,12);
 assert.equal(cityTimeAt(fast,real).getTime(),before);
 assert.equal(cityTimeAt(fast,real+60_000).getTime(),before+720_000);
 assert.equal(fast.revision,original.revision);
 assert.equal(skipCityClock(fast,real+1_000,1,0).rate,12);
 const paused=setCityClockPaused(fast,real+60_000,true);
 const slower=setCityClockRate(paused,real+120_000,4);
 assert.equal(slower.paused,true);
 assert.equal(cityTimeAt(slower,real+180_000).getTime(),before+720_000);
 assert.equal(setCityClockRate(original,real,13),null);
});

test("the focus reconciler must not resume a manually frozen City",async()=>{
 const {cityFocusRequired,setCityClockPaused,setCityClockRate}=await import("../src/city-clock.js");
 const paused={...setCityClockPaused(createCityClock(t),t+H,true),manualPause:true};
 const persisted=readCityClock(JSON.parse(JSON.stringify(paused)));
 const shouldPause=cityFocusRequired({activeStory:false,activeCall:false,transition:false,manualPause:persisted.manualPause});
 assert.equal(shouldPause,true);
 const reconciled=setCityClockPaused(persisted,t+2*H,shouldPause);
 const adjusted=setCityClockRate(reconciled,t+3*H,12);
 assert.equal(adjusted.manualPause,true);
 assert.equal(cityTimeAt(adjusted,t+5*H).getTime(),t+4*H);
 assert.equal(cityFocusRequired({activeStory:false}),false);
});
