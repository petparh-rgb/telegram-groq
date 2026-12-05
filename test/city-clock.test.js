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
