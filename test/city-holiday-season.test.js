import test from "node:test";
import assert from "node:assert/strict";
import {cityHolidaySeason,cityHolidayCalendar,cityHolidayBanner,activeHolidayOuting,cityHolidayNews,cityHolidayOuting} from "../src/city-holiday-season.js";
import {cityHolidayClubArt,cityHolidayClubAsset} from "../src/city-holiday-club-art.js";
import {getCityLocation} from "../src/city-navigation.js";
import {readCitySocial} from "../src/city-social.js";
import {advanceLiveAppointmentTick,CITY_APPOINTMENT_POLL_MS} from "../src/living-world/live-appointment-tick.js";
import {advanceSkippedCityMovement} from "../src/living-world/clock-movement-replay.js";
import {skipCityClock} from "../src/city-clock.js";

const DAY=86400000,H=3600000,worldId="holiday-fixture";
const date=s=>new Date(s),iso=ms=>new Date(ms).toISOString();
test("annual program spans exactly December 31 through January 10, inclusive",()=>{
 for(const y of [2026,2027,2031,2039]){
  const lower=Date.UTC(y,11,31),upper=Date.UTC(y+1,0,11);
  assert.equal(cityHolidaySeason(date(lower-1)),null);
  for(let day=0;day<=10;day++){
   const now=date(lower+day*DAY);
   assert.equal(cityHolidaySeason(now)?.day,day);
   assert.equal(cityHolidaySeason(now)?.year,y);
   assert.match(cityHolidayBanner(now).title,/10 января/u);
   for(const h of [12,13,14,16,19,20]){const e=activeHolidayOuting(date(lower+day*DAY+h*H));if(e)assert.equal(getCityLocation(e.zoneId)?.parent??e.zoneId,e.locationId);}
   assert.ok(cityHolidayCalendar(now).some(row=>row.startsAt.slice(0,10)===now.toISOString().slice(0,10)));
  }
  assert.equal(cityHolidaySeason(date(upper-1))?.endsAt,upper);
  assert.equal(cityHolidaySeason(date(upper)),null);
  assert.equal(cityHolidayBanner(date(upper)),null);
  assert.deepEqual(cityHolidayNews(date(upper)),[]);
  assert.equal(activeHolidayOuting(date(upper+16*H)),null);
  assert.ok(cityHolidayCalendar(date(lower+30*H-1)).some(row=>row.activity==="Новогодняя вечеринка"));
  assert.ok(!cityHolidayCalendar(date(lower+30*H)).some(row=>row.activity==="Новогодняя вечеринка"));
 }
 assert.notEqual(cityHolidayNews(date("2027-01-03T16:00Z"))[0].key,cityHolidayNews(date("2028-01-03T16:00Z"))[0].key);
});

test("City news shows only today's public holiday program, never attendance or future-day reports",()=>{
 const at=Date.parse("2027-01-03T10:00Z");
 const feed=now=>readCitySocial({world:{},worldId,roster:[],cityMs:now,realMs:now,news:true});
 const paid=feed(at).posts.filter(p=>p.title.includes("шоколадом"));
 assert.equal(paid.length,1);
 assert.match(paid[0].text,/Афиша/);
 assert.equal(paid[0].id,feed(at+H).posts.find(p=>p.title===paid[0].title).id);
 assert.equal(feed(at-DAY).posts.some(p=>p.title===paid[0].title),false);
 assert.equal(feed(at+DAY).posts.some(p=>p.title===paid[0].title),false);
});

test("seasonal outings use real routes in normal and skipped time and do not move Max, minors or workers",()=>{
 const start=Date.parse("2027-01-09T13:00Z"),time=date(start);
 const base=Array.from({length:100},(_,i)=>({id:"guest-"+i,name:"Житель "+i,age:30}));
 const selected=base.filter(p=>cityHolidayOuting(p,time)?.locationId==="park").slice(0,5);
 assert.equal(selected.length,5);
 const worker={...selected.at(-1),citySchedule:{profile_key:"city-mayor",schedule_days:[6],schedule_start:12,schedule_end:19,schedule_location:"cityhall",schedule_activity:"Рабочие дела"}};
 const excluded=[worker,{id:"max",name:"Макс",age:35},{id:"minor",name:"Подросток",age:17}];
 const visitors=selected.slice(0,4),roster=[...visitors,...excluded];
 const world={city_clock:{rate:12,revision:0,realAnchorMs:start,cityAnchorMs:start},per_character:Object.fromEntries(roster.map(p=>[p.id,{public_location_id:"center",public_location_at:iso(start)}]))};
 const opts={worldId,roster,lastSimulatedAt:iso(start),expandedZones:true,privateEgress:true};
 const tick=(w,realMs)=>advanceLiveAppointmentTick({...opts,world:w,realMs});
 const first=tick(world,start);
 assert.equal(first.living_world_execution?.arrivals??0,0);
 let next=first;
 for(let now=start+CITY_APPOINTMENT_POLL_MS;now<start+8*60_000;now+=CITY_APPOINTMENT_POLL_MS)next=tick(next,now);
 for(const p of visitors)assert.equal(next.per_character[p.id].public_location_id,"parkalley");
 for(const p of excluded)assert.equal(next.per_character[p.id].public_location_id,"center");
 assert.equal(next.living_world_presence,undefined);
 const paused={...world,city_clock:{...world.city_clock,paused:true,manualPause:true}};
 assert.equal(tick(paused,start+60_000),paused);
 const skip={...world,city_clock:skipCityClock(world.city_clock,start,1,0)};
 const replay=advanceSkippedCityMovement({...opts,world:skip,realMs:start+1000});
 for(const p of visitors)assert.equal(replay.world.per_character[p.id].public_location_id,"parkalley");
 assert.ok(!replay.world.living_world_execution.journal.some(e=>e.actorId===worker.id&&e.locationId==="parkalley"));
});

test("every leisure venue publishes scheduled winter events, including the two separate clubs",async()=>{
 const {cityHolidayProgram}=await import("../src/city-holiday-season.js");
 const {isCityPublicAppointmentOpen}=await import("../src/city-public-meeting-hours.js");
 const locations=["center","park","waterfront","cafe","restaurant","mall","gym","nightclub","stripclub"];
 for(let day=0;day<=10;day++){
  const now=Date.UTC(2026,11,31)+day*DAY;
  const program=cityHolidayProgram(date(now)).filter(e=>e.publishedAt===now);
  assert.deepEqual(locations.filter(id=>!program.some(e=>e.locationId===id)),[]);
  assert.ok(program.some(e=>e.zoneId==="mallshops")&&program.some(e=>e.zoneId==="mallcinema"));
  for(const entry of program){
   assert.ok(getCityLocation(entry.zoneId)&&!getCityLocation(entry.zoneId).private);
   assert.ok(isCityPublicAppointmentOpen(entry.locationId,entry.startsAt,entry.endsAt));
   if(day===10)assert.ok(entry.endsAt<=now+DAY);
  }
  assert.equal(new Set(program.map(e=>e.key)).size,program.length);
 }
});

test("year-specific mayor greeting and illustrated club gallery appear at midnight, not before",async()=>{
 const {cityHolidayClubArt,cityHolidayClubAsset}=await import("../src/city-holiday-club-art.js");
 const at=Date.UTC(2027,0,1), mayor={name:"Павел",citySchedule:{profile_key:"city-mayor"}};
 const news=t=>readCitySocial({world:{},worldId,roster:[mayor],realMs:t,cityMs:t,news:true}).posts;
 const before=news(at-1);
 assert.ok(!before.some(x=>x.title==="Новогоднее обращение мэра"));
 assert.equal(before.find(x=>x.title==="Новогодняя вечеринка").illustration,"club-before");
 const after=news(at);
 const speech=after.find(x=>x.title==="Новогоднее обращение мэра");
 assert.equal(speech.byline,"Мэр · Павел");
 assert.equal(speech.at,at);
 assert.equal(speech.illustration,"mayor");
 assert.match(speech.text,/С Новым годом/u);
 assert.equal(after.filter(x=>x.title===speech.title).length,1);
 assert.equal(news(at+H).find(x=>x.title===speech.title).id,speech.id);
 const gallery=after.find(x=>x.title==="Новогодняя ночь в клубе");
 assert.deepEqual(gallery.gallery,["club-arrival","club-tree","club-bar","club-before","club-music","club-midnight","club-terrace","club-lounge","club-karaoke","club-water"]);
 for(const key of gallery.gallery)assert.ok(cityHolidayClubAsset(cityHolidayClubArt[key].src).length>1024);
});

test("optional arrivals cover cinema, restaurant, gym and the two night destinations",()=>{
 const rosterBase=Array.from({length:100},(_,i)=>({id:"guest-check-"+i,name:"Житель "+i,gender:"male",age:30}));
 const day=Date.UTC(2027,0,3), cases=[
  [16,"mallcinema"],[18,"resthall"],[16,"gymstudio"],[22,"clubdance"],[22,"stripclub"]
 ];
 for(const [hour,zone] of cases){
  const at=day+hour*H,person=rosterBase.find(p=>cityHolidayOuting(p,date(at))?.scheduledZoneId===zone);
  assert.ok(person,zone);
  let world={city_clock:{rate:12,revision:0,realAnchorMs:at,cityAnchorMs:at},per_character:{[person.id]:{public_location_id:"center",public_location_at:iso(at)}}};
  for(let realMs=at;realMs<at+4*60_000;realMs+=CITY_APPOINTMENT_POLL_MS){
   world=advanceLiveAppointmentTick({world,worldId,roster:[person],realMs,lastSimulatedAt:iso(at),expandedZones:true,privateEgress:true});
  }
  assert.equal(world.per_character[person.id].public_location_id,zone);
  assert.ok(world.living_world_execution.journal.some(e=>e.type==="arrive"&&e.locationId===zone));
 }
});

test("every frame in the public holiday carousel has a distinct image and caption",()=>{
 const gallery=cityHolidayNews(date("2027-01-01T00:00:00.000Z")).find(row=>Array.isArray(row.gallery));
 const images=gallery.gallery.map(id=>cityHolidayClubArt[id]);
 const seen=new Set();
 for(const art of images){
  assert.ok(art.caption&&art.alt);
  const bytes=cityHolidayClubAsset(art.src);
  assert.equal(bytes.toString("ascii",8,12),"WEBP");
  assert.ok(!seen.has(art.src));
  seen.add(art.src);
 }
 assert.equal(seen.size,10);
});
