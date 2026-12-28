import test from "node:test";
import assert from "node:assert/strict";
import { getCityRoutine, getCityVisitors, getCityZoneRoutine, weightedLeisureChoice, personalOuting } from "../src/city-routines.js";

const sofia = {id:"sofia",name:"София",age:"27"};
const roman = {id:"roman",name:"Роман",age:"32"};
const at = value => new Date(value + "Z");

test("Sofia trains while Roman works on Monday and Saturday", () => {
  for (const date of ["2026-12-07", "2026-12-05"]) {
    const time = at(date + "T16:30:00");
    assert.equal(getCityRoutine(sofia,time).activity,"Тренировка");
    assert.equal(getCityRoutine(roman,time).activity,"Работа в зале");
    assert.deepEqual(getCityVisitors([sofia,roman],"gym",time).map(x=>x.characterId),["roman","sofia"]);
  }
});
test("Sunday is not a training or work day for either character", () => {
  assert.deepEqual(getCityVisitors([sofia,roman],"gym",at("2026-12-06T16:30:00")),[]);
});
test("training start is inclusive, end exclusive, without any AI or persisted activity claims", () => {
  assert.equal(getCityRoutine(sofia,at("2026-12-07T15:59:00")).locationId,null);
  assert.equal(getCityRoutine(sofia,at("2026-12-07T16:00:00")).locationId,"gym");
  assert.equal(getCityRoutine(sofia,at("2026-12-07T18:00:00")).locationId,null);
});
test("all eleven existing adult characters have schedules with valid public locations", () => {
  for (const name of ["Алина","Анна","Артём","Виктория","Влад","Дарья","Дмитрий","Илья","Роман","София","Сюзи"]) {
    const result = getCityRoutine({id:name,name,age:"27"},at("2026-12-07T13:00:00"));
    assert.ok(result?.locationId,name);
  }
});
test("private homes are not exposed; unknown, minor, missing age and player records are excluded", () => {
  const time = at("2026-12-07T16:30:00");
  assert.deepEqual(getCityVisitors([sofia,roman],"home",time),[]);
  assert.deepEqual(getCityVisitors([{...sofia,age:"17"},{...roman,age:null},{id:"max",name:"Макс",age:"35"},{id:"new",name:"constructor",age:"30"}],"gym",time),[]);
  assert.equal(getCityVisitors([sofia,sofia],"gym",time).length,1);
});

test("public leisure varies across days but remains stable within each time slot", () => {
  const character = {id:"alina",name:"Алина",age:"27"};
  const places = new Set();
  for (let day = 1; day <= 31; day++) {
    const time = new Date(Date.UTC(2026,11,day,17,5));
    if ([0,6].includes(time.getUTCDay())) continue;
    const first = getCityRoutine(character,time);
    const later = getCityRoutine(character,new Date(time.getTime()+30*60000));
    assert.deepEqual(first,later);
    assert.equal(first.activity,"Свободное время");
    assert.ok(["park","cafe","mall","waterfront","restaurant"].includes(first.locationId));
    assert.equal(getCityVisitors([character],first.locationId,time).length,1);
    places.add(first.locationId);
  }
  assert.ok(places.size > 1);
});

test("daily variation leaves fixed work and exercise slots unchanged", () => {
  for (let day=1;day<=31;day++) {
    const time = new Date(Date.UTC(2026,11,day,16,30));
    if ([1,2,4,6].includes(time.getUTCDay())) {
      assert.equal(getCityRoutine(sofia,time).locationId,"gym");
      assert.equal(getCityRoutine(roman,time).locationId,"gym");
    }
  }
  assert.equal(getCityRoutine({...sofia,age:"121"},at("2026-12-07T16:30:00")),null);
});

test("public zone forecasts stay within their parent and never disclose private rooms",()=>{
  const people=[sofia,roman,{id:"alina",name:"Алина",age:27}];
  const time=at("2026-12-07T16:30:00");
  for(const person of people){
    const base=getCityRoutine(person,time),zone=getCityZoneRoutine(person,time);
    assert.equal(zone.parentLocationId,base.locationId);
    assert.deepEqual(zone,getCityZoneRoutine(person,at("2026-12-07T16:59:00")));
    assert.ok(getCityVisitors([person],zone.locationId,time).some(v=>v.characterId===person.id));
  }
  for(const room of ["gymchanging","gymshower","homebedroom","clubstallone","parkrestroom"])assert.deepEqual(getCityVisitors(people,room,time),[]);
});

test("optional nightlife is stable across midnight and never scheduled in closed hours",()=>{
  let found=0,stayedHome=0;
  for(let day=1;day<=30;day++){
    const evening=new Date(Date.UTC(2026,11,day,23)),morning=new Date(evening.getTime()+2*3600000);
    const routine=getCityRoutine(sofia,evening);
    assert.equal(routine.locationId,getCityRoutine(sofia,morning).locationId);
    if(routine.locationId==="nightclub"){found++;assert.ok(["clubdance","clubbar","clublounge"].includes(getCityZoneRoutine(sofia,evening).locationId));}
    else stayedHome++;
    assert.notEqual(getCityRoutine(sofia,new Date(Date.UTC(2026,11,day,6))).locationId,"nightclub");
  }
  assert.ok(found>0&&stayedHome>0);
});

test("registered slots override default forecasts and retain an exact public subzone",()=>{
 const c={...sofia,citySchedule:{schedule_days:[1,3,5],schedule_start:10,schedule_end:12,schedule_location:"gymweights",schedule_activity:"Тренируется"}};
 const time=at("2026-12-07T10:30:00");
 assert.equal(getCityRoutine(c,time).locationId,"gym");
 assert.equal(getCityZoneRoutine(c,time).locationId,"gymweights");
 assert.equal(getCityVisitors([c],"gymweights",time).length,1);
 assert.equal(getCityRoutine(c,at("2026-12-07T12:00:00")).locationId,"center");
 assert.equal(getCityVisitors([c],"gymrestroom",time).length,0);
 assert.equal(getCityRoutine({...c,age:"17"},time),null);
 assert.equal(getCityRoutine({...c,citySchedule:{...c.citySchedule,schedule_location:"gymrestroom"}},time).locationId,"center");
});
test("registered overnight slot follows start day, excludes closed hours",()=>{
 const c={...roman,citySchedule:{schedule_days:[1],schedule_start:22,schedule_end:2,schedule_location:"clubbar",schedule_activity:"Работает"}};
 assert.equal(getCityZoneRoutine(c,at("2026-12-07T23:00:00")).locationId,"clubbar");
 assert.equal(getCityZoneRoutine(c,at("2026-12-08T01:00:00")).locationId,"clubbar");
 assert.notEqual(getCityRoutine(c,at("2026-12-08T06:00:00")).activity,"Работает");
});

test("Sofia stays home from 06:00 until 10:00 city time, even during overlapping registered slots", () => {
  const withShift = { ...sofia, citySchedule: { schedule_days: [1], schedule_start: 8, schedule_end: 12,
    schedule_location: "gymweights", schedule_activity: "Тренировка" } };
  assert.equal(getCityRoutine(withShift, at("2026-12-07T06:00:00")).locationId, "home");
  assert.equal(getCityZoneRoutine(withShift, at("2026-12-07T09:59:59")).locationId, "home");
  assert.equal(getCityRoutine(withShift, at("2026-12-07T10:00:00")).locationId, "gym");
  assert.equal(getCityRoutine(sofia, at("2026-12-06T09:30:00")).locationId, "home");
  assert.deepEqual(getCityVisitors([sofia], "home", at("2026-12-07T09:00:00")), []);
});

test("authored leisure preferences have bounded weights without excluding alternatives",()=>{
 const choices=["cafe","park","mall","restaurant"],preferred=["park","cafe"];
 const counts=Object.fromEntries(choices.map(id=>[id,0]));
 for(let hash=0;hash<70;hash++)counts[weightedLeisureChoice(choices,preferred,hash)]++;
 assert.deepEqual(counts,{cafe:20,park:30,mall:10,restaurant:10});
 assert.equal(weightedLeisureChoice([],[],0),null);
});
test("optional resident outings stay stable within each block and allow days of rest",()=>{
 const c={id:"mark",name:"Марк",age:30};let visits=0,rest=0;
 for(let day=1;day<=31;day++){
  const time=new Date(Date.UTC(2026,11,day,19,10));
  const visit=personalOuting(c,time);
  assert.deepEqual(visit,personalOuting(c,new Date(+time+30*60000)));
  if(visit){visits++;assert.ok(["center","waterfront","park","cafe"].includes(visit.locationId));}else rest++;
 }
 assert.ok(visits>0&&rest>0);
 assert.equal(personalOuting({...c,name:"Неизвестный"},at("2026-12-07T19:00:00")),null);
});
test("named residents without an authored work block still keep weekday hours and evening plans",()=>{
 const mark={id:"mark",name:"Марк",age:30};
 const noon=new Date("2026-12-07T12:00:00Z");
 const work=getCityRoutine(mark,noon);
 assert.equal(work.activity,"Рабочие дела");
 assert.ok(["office","center","cafe","mall","bank"].includes(work.locationId));
 assert.deepEqual(work,getCityRoutine(mark,new Date("2026-12-07T12:20:00Z")));
 assert.equal(getCityRoutine({id:"unknown",name:"Незнакомый",age:30},noon),null);
 assert.equal(getCityRoutine(mark,new Date("2026-12-07T03:00:00Z")),null);
 const evening=new Date("2026-12-07T19:10:00Z");
 assert.deepEqual(getCityRoutine(mark,evening),personalOuting(mark,evening));
 assert.equal(getCityRoutine({id:"alina",name:"Алина",age:27},noon).locationId,"office");
});

test("an adult resident without a named or registered schedule can have leisure destinations", () => {
  const resident = { id: "new-resident", name: "Леонид", age: 31 };
  const outings = Array.from({ length: 14 }, (_, day) =>
    personalOuting(resident, new Date(Date.UTC(2026, 11, 1 + day, 19)), true));
  assert.ok(outings.some(routine => routine?.locationId));
  assert.equal(getCityRoutine(resident, new Date("2026-12-07T03:00:00Z")), null);
});

test("Sofia alternates distinct lunch and evening venues, with safe rooms inside them",()=>{
 const lunch=[], evening=[];
 for(let day=6;day<=12;day++){
   const midday=new Date(Date.UTC(2026,11,day,13,5));
   const night=new Date(Date.UTC(2026,11,day,19,5));
   for(const time of [midday,night]){
     const routine=getCityRoutine(sofia,time), zone=getCityZoneRoutine(sofia,time);
     assert.equal(routine.activity,"Свободное время");
     assert.equal(zone.parentLocationId,routine.locationId);
     assert.notEqual(zone.locationId,routine.locationId);
     assert.equal(getCityVisitors([sofia],zone.locationId,time).length,1);
   }
   lunch.push(getCityRoutine(sofia,midday).locationId);
   evening.push(getCityRoutine(sofia,night).locationId);
 }
 assert.ok(new Set(lunch).size>=4);
 assert.ok(new Set(evening).size>=5);
 const before=getCityZoneRoutine(sofia,at("2026-12-10T16:05:00"));
 const after=getCityZoneRoutine(sofia,at("2026-12-10T17:05:00"));
 assert.notEqual(before.locationId,after.locationId);
});
