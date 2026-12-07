import test from "node:test";
import assert from "node:assert/strict";
import {readCityLifeCalendar,readCityLifeHints,advanceCityLife} from "../src/living-world/city-life.js";
const H=3600000,DAY=24*H,t=Date.parse("2026-12-07T00:00:00Z");
const worldId="w",characters=[{id:"a",name:"Алина",age:26},{id:"b",name:"София",age:27},{id:"d",name:"Макс",age:30}];
const days=Array.from({length:30},(_,i)=>t+i*DAY);
const day=days.find(d=>readCityLifeCalendar({worldId,cityMs:d+12*H}).some(n=>n.announcedAt===d+8*H));
const now=day+12*H;
const notice=readCityLifeCalendar({worldId,cityMs:now}).find(n=>n.announcedAt===day+8*H);
const base={worldId,characters,cityMs:now,realMs:now,realStart:day,runKey:"worldlife:w:s:checkpoint",eventCityAt:at=>at};
const p={notice_id:notice.id,participant_ids:["a","b"],reaction:"discussed",event_description:"Алина и София обсудили городское объявление"};
const e={world_id:worldId,event_type:"offscreen",event_key:base.runKey+":event:0",description:p.event_description,participant_ids:["a","b"],known_by:["a","b"],occurred_at:new Date(now-H).toISOString()};
const args={...base,proposals:[p],savedRows:[e]};
test("city calendar is deterministic, stable across ticks and not visible before publication",()=>{
 assert.ok(notice);
 assert.deepEqual(readCityLifeCalendar({worldId,cityMs:now}),readCityLifeCalendar({worldId,cityMs:now}));
 assert.equal(readCityLifeCalendar({worldId,cityMs:day+7*H}).some(n=>n.id===notice.id),false);
 const active=readCityLifeCalendar({worldId,cityMs:notice.startsAt}).find(n=>n.id===notice.id);
 assert.equal(active.status,"scheduled_window");
 const elapsed=readCityLifeCalendar({worldId,cityMs:notice.endsAt+H}).find(n=>n.id===notice.id);
 assert.equal(elapsed.status,"window_elapsed");
});
test("reaction requires exact new event, visible notice at actual city time and available participants",()=>{
 const s=advanceCityLife(args);
 assert.equal(s.items.length,1);assert.equal(s.items[0].cityAt,now-H);
 for(const patch of [{savedRows:[]},{savedRows:[e,e]},{savedRows:[{...e,known_by:["a"]}]},{savedRows:[{...e,world_id:"other"}]},{occupiedIds:["a"]},{proposals:[{...p,notice_id:"0".repeat(32)}]},{eventCityAt:()=>day+7*H},{eventCityAt:()=>now+H},{eventCityAt:null}]){
  assert.equal(advanceCityLife({...args,...patch}).items.length,0);
 }
 assert.deepEqual(advanceCityLife({...args,previous:s}),s);
});
test("calendar does not fabricate attendance, and reaction memory is scoped and bounded",()=>{
 const s=advanceCityLife(args),h=readCityLifeHints({...base,previous:s});
 assert.deepEqual(h.reactions,[{notice_id:notice.id,participant_ids:["a","b"],reaction:"discussed"}]);
 assert.deepEqual(readCityLifeHints({...base,previous:s,occupiedIds:["b"]}).reactions,[]);
 assert.equal(advanceCityLife({...args,previous:s,savedRows:[{...e,event_key:base.runKey+":event:1"}]}).items.length,1);
 assert.equal(advanceCityLife({...base,previous:s,cityMs:now+8*DAY,realMs:now+8*DAY}).items.length,0);
});
