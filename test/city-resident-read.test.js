import test from "node:test";
import assert from "node:assert/strict";
import { loadCityResidentRoster } from "../src/city-resident-read.js";
import { getCityRoutine,getCityZoneRoutine,getCityVisitors } from "../src/city-routines.js";
import { buildCityCalendar } from "../src/city-calendar.js";
import { buildCityMeeting } from "../src/city-meetings.js";
import { FIRST_WAVE } from "../src/city-resident-catalog.js";

const world="10000000-0000-0000-0000-000000000001";
const foreign="10000000-0000-0000-0000-000000000002";
const id=i=>"20000000-0000-0000-0000-"+String(i).padStart(12,"0");
const legacy={world_id:world,character_id:id(1),profile_key:null};
function membership(p,i){return {world_id:world,character_id:id(i),profile_key:p.key,schedule_days:p.schedule.days,schedule_start:p.schedule.start,schedule_end:p.schedule.end,schedule_location:p.schedule.locationId,schedule_activity:p.schedule.activity};}
const karina=FIRST_WAVE.find(p=>p.key==="karina");
const shift=membership(karina,2);
const profiles=[{id:id(1),name:"София",age:"27",portrait_url:"existing"},{id:id(2),name:"Карина",age:"26",portrait_url:null}];
function dbFor(rows,people,requests=[]){return async(table,params)=>{requests.push({table,params});return table==="city_world_residents"?rows:people;};}

test("scoped roster uses explicit IDs and keeps legacy profile data",async()=>{
 const requests=[];
 const roster=await loadCityResidentRoster(dbFor([legacy,shift],profiles,requests),world);
 assert.equal(requests[0].params.world_id,"eq."+world);
 assert.equal(requests[1].params.id,"in.("+id(1)+","+id(2)+")");
 assert.equal(roster[0].portrait_url,"existing");
 assert.equal(roster[0].residentMembership.schedule,null);
 assert.equal(roster[1].residentMembership.schedule.locationId,"clubbar");
 assert.equal(getCityRoutine(roster[0],new Date("2026-12-07T16:00:00Z")).locationId,"gym");
});
test("new residents have exact forecast zones, building overview and meeting eligibility",async()=>{
 const [person]=await loadCityResidentRoster(dbFor([shift],[profiles[1]]),world);
 const midnight=new Date("2026-12-05T03:00:00Z");
 assert.equal(getCityRoutine(person,midnight).locationId,"nightclub");
 assert.equal(getCityZoneRoutine(person,midnight).locationId,"clubbar");
 assert.equal(getCityZoneRoutine(person,midnight).parentLocationId,"nightclub");
 assert.equal(getCityVisitors([person],"clubbar",midnight).length,1);
 assert.equal(getCityVisitors([person],"clubdance",midnight).length,0);
 assert.ok(buildCityMeeting({character:person,locationId:"clubbar",expectedLocationId:"clubbar",now:midnight}));
 assert.equal(buildCityMeeting({character:person,locationId:"clubdance",expectedLocationId:"clubdance",now:midnight}),null);
 const closed=new Date("2026-12-05T06:00:00Z");
 assert.equal(getCityRoutine(person,closed).locationId,null);
 const renamed={...person,name:"Новое имя"};
 assert.equal(getCityZoneRoutine(renamed,midnight).locationId,"clubbar");
 assert.ok(buildCityCalendar([person],midnight).some(p=>p.characterId===person.id&&p.endsAt==="2026-12-05T06:00:00.000Z"));
});
test("gym reception maps to gym building while retaining exact zone",async()=>{
 const p=FIRST_WAVE.find(p=>p.key==="kristina");
 const [person]=await loadCityResidentRoster(dbFor([membership(p,3)],[{id:id(3),name:p.name,age:String(p.age)}]),world);
 const now=new Date("2026-12-07T10:00:00Z");
 assert.equal(getCityRoutine(person,now).locationId,"gym");
 assert.equal(getCityZoneRoutine(person,now).locationId,"reception");
 assert.equal(getCityVisitors([person],"gymweights",now).length,0);
});
test("no global fallback for empty, truncated, mixed or incomplete roster",async()=>{
 const requests=[];
 assert.deepEqual(await loadCityResidentRoster(dbFor([],profiles,requests),world),[]);
 assert.equal(requests.length,1);
 await assert.rejects(loadCityResidentRoster(dbFor([{...shift,world_id:foreign}],profiles),world));
 await assert.rejects(loadCityResidentRoster(dbFor([shift],profiles),world));
 await assert.rejects(loadCityResidentRoster(dbFor([shift],[]),world));
 await assert.rejects(loadCityResidentRoster(dbFor([shift,shift],profiles),world));
 await assert.rejects(loadCityResidentRoster(dbFor([{...shift,schedule_days:null}],profiles),world));
 await assert.rejects(loadCityResidentRoster(dbFor([{...shift,schedule_location:"gymchanging"}],profiles),world));
 await assert.rejects(loadCityResidentRoster(dbFor(Array.from({length:101},()=>legacy),profiles),world));
});
for(const size of [23,50])test("complete scoped roster of "+size+" retains schedules",async()=>{
 const rows=Array.from({length:size},(_,i)=>membership(FIRST_WAVE[i%FIRST_WAVE.length],i+10));
 const people=rows.map((r,i)=>({id:r.character_id,name:"Житель "+i,age:"30"}));
 const roster=await loadCityResidentRoster(dbFor(rows,people),world);
 assert.equal(roster.length,size);
 assert.ok(roster.every(p=>p.residentMembership.schedule));
});
