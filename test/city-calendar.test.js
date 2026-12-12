import test from "node:test";
import assert from "node:assert/strict";
import { buildCityCalendar, projectCityBirthdays, readWorldSimulationStatus } from "../src/city-calendar.js";

const sofia = { id: "s", name: "София", age: "27" };
const roman = { id: "r", name: "Роман", age: "32" };
const now = new Date("2026-12-07T16:30:00Z");
test("calendar includes current routine, clips to 24 hours and does not invent past events", () => {
  const plans = buildCityCalendar([sofia, roman], now);
  const training = plans.find(p => p.characterId === "s" && p.activity === "Тренировка");
  assert.equal(training.startsAt, now.toISOString());
  assert.equal(training.endsAt, "2026-12-07T18:00:00.000Z");
  assert.ok(plans.some(p => p.characterId === "r" && p.activity === "Работа в зале"));
  for (const p of plans) {
    assert.ok(Date.parse(p.startsAt) >= now.getTime());
    assert.ok(Date.parse(p.endsAt) <= now.getTime() + 86400000);
    assert.ok(Date.parse(p.startsAt) < Date.parse(p.endsAt));
  }
  assert.deepEqual(plans.map(p=>p.startsAt), plans.map(p=>p.startsAt).sort());
});
test("calendar respects active story membership, rejects uncertain state and removes duplicate records", () => {
  assert.ok(buildCityCalendar([sofia, roman], now, {active:true, occupiedIds:["s"]}).every(p=>p.characterId==="r"));
  assert.deepEqual(buildCityCalendar([sofia, roman], now, {active:true, occupiedIds:[]}),[]);
  assert.deepEqual(buildCityCalendar([sofia, roman], now, {uncertain:true}),[]);
  assert.deepEqual(buildCityCalendar([sofia, sofia], now), buildCityCalendar([sofia], now));
  assert.deepEqual(buildCityCalendar([{...sofia,age:"17"}],now),[]);
});
test("status is read-only and cannot expose another world's timestamp", async () => {
  const last = "2026-12-07T16:00:00Z";
  const status = await readWorldSimulationStatus(async (table,params)=>{
    assert.equal(table,"bot_world_states");
    assert.equal(params.world_id,"eq.world-a");
    assert.equal(params.select,"world_id,last_simulated_at");
    return [{world_id:"world-b",last_simulated_at:"2026-12-07T15:00:00Z"},{world_id:"world-a",last_simulated_at:last}];
  },"world-a");
  assert.equal(status,last);
  assert.equal(await readWorldSimulationStatus(async()=>[{world_id:"other",last_simulated_at:last}],"world-a"),null);
  await assert.rejects(()=>readWorldSimulationStatus(async()=>null,"world-a"));
});

test("birthday calendar shows only declared residents' dates without a fabricated place", () => {
  const people=[{id:"sofia",name:"София"},{id:"other",name:"Другой житель"}];
  const declared={sofia:"2026-12-12",other:"2026-02-31",unknown:"2026-12-10"};
  const [birthday,...rest]=projectCityBirthdays(people,new Date("2026-12-10T18:00:00Z"),declared);
  assert.deepEqual(rest,[]);
  assert.deepEqual(birthday,{kind:"birthday",characterId:"sofia",name:"София",locationName:"",activity:"День рождения",
    startsAt:"2026-12-12T00:00:00.000Z",endsAt:"2026-12-13T00:00:00.000Z"});
  assert.equal(projectCityBirthdays(people,new Date("2026-12-12T20:00:00Z"),declared).length,1);
  assert.deepEqual(projectCityBirthdays(people,new Date("2026-12-13T00:00:00Z"),declared),[]);
  assert.equal(projectCityBirthdays(people,new Date("2027-12-10T18:00:00Z"),declared)[0].startsAt,"2027-12-12T00:00:00.000Z");
});

test("Sofia's calendar matches the actual routine at every half hour of the week",async()=>{
 const {getCityRoutine}=await import("../src/city-routines.js");
 const start=Date.parse("2026-12-07T00:00:00Z");
 const dayMs=86400000;
 for(let day=0;day<7;day++){
  const midnight=start+day*dayMs;
  const plans=buildCityCalendar([sofia],new Date(midnight));
  for(let at=midnight;at<midnight+dayMs;at+=30*60000){
   const routine=getCityRoutine(sofia,new Date(at));
   const row=plans.find(p=>Date.parse(p.startsAt)<=at&&at<Date.parse(p.endsAt));
   assert.equal(row?.activity,routine?.locationId&&routine.locationId!=="home"?routine.activity:undefined,new Date(at).toISOString());
  }
 }
});
