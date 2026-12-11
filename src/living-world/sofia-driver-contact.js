import {citySofiaId} from "../city-sofia-wardrobe.js";
import {getCityZoneRoutine} from "../city-routines.js";
import {SOFIA_DRIVER_PROFILE} from "../sofia-romantic-initiative.js";
import {readCityClock} from "../city-clock.js";
const M=60_000,D=24*60*M,PLACE="residential";
const safe=v=>Number.isSafeInteger(v)&&v>=0;
const dayWindows=[[12*60+30,14*60],[16*60,17*60]];
const adult=c=>/^\d{1,3}$/u.test(String(c?.age))&&+c.age>=18&&+c.age<=120;
function actors(roster){
 if(!Array.isArray(roster))return null;
 const s=roster.find(c=>c.id===citySofiaId&&adult(c)),d=roster.filter(c=>c.citySchedule?.profile_key===SOFIA_DRIVER_PROFILE&&adult(c));
 return s&&d.length===1&&s.id!==d[0].id?{s,d:d[0]}:null;
}
const available=(world,id)=>!world.per_character?.[id]?.living_world_vacation_id&&!world.per_character?.[id]?.living_world_home_rest&&!world.per_character?.[id]?.hotel_booking_id;
function slot({world,roster,cityMs}){
 const a=actors(roster);
 if(!a||!safe(cityMs)||!available(world,a.s.id)||!available(world,a.d.id))return null;
 const at=new Date(cityMs),minute=at.getUTCHours()*60+at.getUTCMinutes(),week=at.getUTCDay();
 const window=dayWindows.find(([start,end])=>start<=minute&&minute<end);
 if(!window||week===0||week===6)return null;
 const sofia=getCityZoneRoutine(a.s,at),driver=getCityZoneRoutine(a.d,at);
 if(sofia?.activity!=="Свободное время"||(driver?.parentLocationId??driver?.locationId)!==PLACE||!/водител/iu.test(driver.activity||""))return null;
 const start=Math.floor(cityMs/D)*D+window[0]*M;
 return {...a,start,end:start+(window[1]-window[0])*M};
}

export function driverWorkObjective({world,roster,actorId,cityMs}){
 const plan=slot({world,roster,cityMs});
 if(!plan||![plan.s.id,plan.d.id].includes(actorId))return null;
 return {locationId:PLACE,activity:"Сверяет поездки с водителем",meetingId:"driver-work-"+plan.start,driverWork:true};
}
function ledger(world,worldId){
 const raw=world?.living_world_sofia_driver_contact;
 if(raw==null)return {version:1,worldId,records:[],sample:null};
 if(raw.worldId!==worldId||raw.version!==1||!Array.isArray(raw.records)||raw.records.length>24||
  raw.records.some(x=>!safe(x.start)||!safe(x.minutes)||x.minutes<15||x.minutes>60||typeof x.driverId!=="string"))return null;
 return raw;
}
function verifiedArrival(world,worldId,id,realMs){
 const p=world.per_character?.[id],at=Date.parse(p?.public_location_at??"");
 if(p?.public_location_id!==PLACE||p?.private_zone_id||p?.living_world_trip_id||p?.shared_home_at||
  !safe(at)||at>realMs||realMs-at>40*M)return null;
 const e=world.living_world_execution?.journal?.findLast?.(j=>j.actorId===id);
 return e?.type==="arrive"&&e?.worldId===worldId&&e?.locationId===PLACE&&e.recordedAt===p.public_location_at&&
  e.revision>0&&e.id==="lw-"+e.revision&&e.knownBy?.length===1&&e.knownBy[0]===id?e.id:null;
}
// Same real arrivals must still be current on a later tick; a time skip,
 // a shared forecast, or a single coordinate does not accrue time.
export function observeDriverContact({world,worldId,roster,cityMs,realMs}){
 const p=slot({world,roster,cityMs}),old=ledger(world,worldId);
 if(!old||!p||old.records.some(x=>x.start===p.start))return world;
 const s=verifiedArrival(world,worldId,p.s.id,realMs),d=verifiedArrival(world,worldId,p.d.id,realMs);
 if(!s||!d)return world;
 const clock=readCityClock(world.city_clock)?.revision??null;
 const sample=old.sample;
 const same=sample?.start===p.start&&sample?.driverId===p.d.id&&sample?.s===s&&sample?.d===d&&sample?.clock===clock;
 if(same&&(!safe(sample.cityMs)||!safe(sample.realMs)||cityMs<sample.cityMs||realMs<sample.realMs))return world;
 const duration=same?Math.floor((cityMs-sample.cityMs)/M):0;
 if(same&&duration<15)return world;
 if(same&&duration<=60&&realMs>sample.realMs&&realMs-sample.realMs<=20*M)
  return {...world,living_world_sofia_driver_contact:{...old,sample:null,records:[...old.records,{start:p.start,driverId:p.d.id,minutes:duration}].slice(-24)}};
 return {...world,living_world_sofia_driver_contact:{...old,sample:{s,d,start:p.start,driverId:p.d.id,clock,cityMs,realMs}}};
}
export function driverContactMinutes({world,worldId,roster,cityMs}){
 const d=actors(roster)?.d,old=ledger(world,worldId);
 if(!d||!old||!safe(cityMs))return 0;
 return old.records.filter(x=>x.driverId===d.id&&x.start<=cityMs&&cityMs-x.start<=7*D).reduce((n,x)=>n+x.minutes,0);
}
