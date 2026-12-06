import test from "node:test";
import assert from "node:assert/strict";
import { prioritizeWorldResidents, compactRoutineForecast, nextResidentBackgroundCheckpoint } from "../src/world-background-priority.js";

test("background priority is oldest-first and excludes active story participants", () => {
  const people = Array.from({length: 50}, (_, i) => ({id:"p"+String(i).padStart(2,"0")}));
  const state = {p00:{last_background_update_at:"2026-12-01T10:00:00Z"}};
  assert.deepEqual(prioritizeWorldResidents(people,state,["p01"]), ["p02","p03","p04","p05","p06","p07"]);
});
test("confirmed resident updates rotate the priority queue", () => {
  const people = Array.from({length: 23}, (_, i) => ({id:"p"+String(i).padStart(2,"0")}));
  const state = {};
  const reached = new Set();
  for(let i=0;i<4;i++){
    const priority = prioritizeWorldResidents(people,state);
    for(const id of priority){
      reached.add(id);
      state[id] = {last_background_update_at:new Date(Date.UTC(2026,11,1,i)).toISOString()};
    }
  }
  assert.equal(reached.size,23);
});
test("omitted, empty and occupied characters do not acquire a fresh checkpoint", () => {
  const prev = {last_background_update_at:"old"};
  for(const update of [undefined,{}, {current_activity:" "}]){
    assert.equal(nextResidentBackgroundCheckpoint(prev,update,"new"),"old");
  }
  assert.equal(nextResidentBackgroundCheckpoint(prev,{current_activity:"working"},"new",true),"old");
  assert.equal(nextResidentBackgroundCheckpoint(prev,{current_activity:"working"},"new"),"new");
});
test("compacts identical hourly schedules and never bridges free time", () => {
  const now=Date.parse("2026-12-01T00:00:00Z");
  const result=compactRoutineForecast({id:"c"},now,(_,time)=>{
    const h=time.getUTCHours();
    return [1,2,4,5].includes(h)?{activity:"Работа",locationId:"center"}:{activity:"Свободное время"};
  });
  assert.equal(result.intervals.length,2);
  assert.deepEqual(result.intervals[0],{from:"2026-12-01T01:00:00.000Z",until:"2026-12-01T03:00:00.000Z",activity:"Работа"});
});
test("nightclub forecast retains its optional location and exclusive end", () => {
  const now=Date.parse("2026-12-01T20:00:00Z");
  const result=compactRoutineForecast({id:"c"},now,(_,time)=>{
    return [22,23,0,1].includes(time.getUTCHours())?{activity:"Отдых",locationId:"nightclub"}:null;
  });
  assert.equal(result.intervals.length,1);
  assert.deepEqual(result.intervals[0],{from:"2026-12-01T22:00:00.000Z",until:"2026-12-02T02:00:00.000Z",activity:"Отдых",optional_location:"nightclub"});
});
