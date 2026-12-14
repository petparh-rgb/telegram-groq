import test from "node:test";
import assert from "node:assert/strict";
import {readCityBackgroundPopulation} from "../src/city-background-population.js";

test("background population is calendar-only, consistent, anonymous and distinct from named residents",()=>{
 const base=Date.parse("2026-12-07T00:00Z");
 for(let i=0;i<7*24*4;i++){
  const at=new Date(base+i*15*60000),a=readCityBackgroundPopulation(at);
  assert.deepEqual(Object.keys(a),["total","working","home","leisure","errands"]);
  assert.ok(Object.values(a).every(x=>Number.isSafeInteger(x)&&x>=0));
  assert.equal(a.total,6_000_000);
  assert.equal(a.total,a.working+a.home+a.leisure+a.errands);
  assert.deepEqual(a,readCityBackgroundPopulation(new Date(at)));
 }
 assert.ok(readCityBackgroundPopulation(new Date(base+14*3600000)).working>
   readCityBackgroundPopulation(new Date(base+3*3600000)).working);
 assert.ok(readCityBackgroundPopulation(new Date(base+5*86400000+14*3600000)).leisure>
   readCityBackgroundPopulation(new Date(base+14*3600000)).leisure);
 assert.equal(readCityBackgroundPopulation(new Date(NaN)),null);
});
