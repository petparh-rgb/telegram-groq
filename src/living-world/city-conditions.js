// Deterministic fictional conditions. Never uses real-world weather or
// invented visitor counts. Restrictions govern NEW autonomous entry only.
import {createHash} from "node:crypto";
import {getCityLocation} from "../city-navigation.js";
import {projectWorldLocation,isPublicMovementLocation} from "../city-world-location.js";
const H=3600000,DAY=24*H;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hash=(...args)=>parseInt(createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,8),16);
const indoor=["cafe","mall","restaurant"];
const outdoor=new Set(["park","waterfront"]);
const monitored=["center","park","waterfront","cafe","mall","restaurant","office","gym","nightclub","residential"];
export function conditionParent(locationId){
 if(!isPublicMovementLocation(locationId))return null;
 const loc=getCityLocation(locationId);
 return loc?.parent||locationId;
}
export function readCityConditions({worldId,cityMs}={}){
 if(!key(worldId)||!time(cityMs))return null;
 const day=Math.floor(cityMs/DAY)*DAY,block=Math.floor(cityMs/(6*H));
 const draw=hash(worldId,block,"weather-v1")%100;
 const weather=draw<45?"clear":draw<75?"cloudy":draw<95?"rain":"heavy_rain";
 const restrictions=[];
 // Only nonessential leaf venues; no roads, homes or emergency destinations.
 const roll=hash(worldId,day,"venue-v1");
 if(roll%100<25&&time(day+20*H)){
  const location_id=roll%2?"cafe":"restaurant",startsAt=day+(12+(Math.floor(roll/100)%5))*H,endsAt=startsAt+2*H;
  if(cityMs>=startsAt&&cityMs<endsAt)restrictions.push({location_id,startsAt,endsAt,reason:"temporary_service_pause"});
 }
 return {weather,weather_since:block*6*H,weather_until:time((block+1)*6*H)?(block+1)*6*H:null,restrictions};
}
export function cityEntryAllowed(worldId,locationId,cityMs){
 const conditions=readCityConditions({worldId,cityMs}),parent=conditionParent(locationId);
 return Boolean(conditions&&parent&&!conditions.restrictions.some(r=>r.location_id===parent));
}
export function readObservedCrowding({world,characters,realMs}={}){
 if(!Array.isArray(characters)||!time(realMs))return [];
 const counts=new Map(),seen=new Set();
 for(const c of characters.slice(0,100)){
  const id=String(c?.id??"");
  if(!key(id)||seen.has(id)||!/^\d{1,3}$/.test(String(c.age??"").trim())||Number(c.age)<18||Number(c.age)>120||String(c.name??"").trim().toLocaleLowerCase("ru-RU")==="макс")continue;
  seen.add(id);
  const pos=projectWorldLocation({world_state:world},id,new Date(realMs));
  if(!pos||realMs-Date.parse(pos.observedAt)>30*60000)continue;
  const parent=conditionParent(pos.locationId);
  if(monitored.includes(parent))counts.set(parent,(counts.get(parent)||0)+1);
 }
 return [...counts].sort(([a],[b])=>a.localeCompare(b)).map(([location_id,observed_residents])=>({location_id,observed_residents,level:observed_residents>=5?"busy":observed_residents>=3?"moderate":"light"}));
}
export function applyCityConditionsRoutine(routine,{worldId,actorId,cityMs,registered=false}={}){
 if(!routine||registered||routine.activity!=="Свободное время"||routine.meetingId||routine.needKind||routine.lifePlanId||routine.initiativeChoice||routine.initiativeStay||routine.scheduledZoneId||!key(actorId))return routine;
 const conditions=readCityConditions({worldId,cityMs}),parent=conditionParent(routine.locationId);
 if(!conditions||!parent||(!outdoor.has(parent)&&!indoor.includes(parent)))return routine;
 const closed=!cityEntryAllowed(worldId,routine.locationId,cityMs),wet=outdoor.has(parent)&&["rain","heavy_rain"].includes(conditions.weather);
 if(!closed&&!wet)return routine;
 const alternatives=indoor.filter(id=>id!==parent&&cityEntryAllowed(worldId,id,cityMs));
 if(!alternatives.length)return routine;
 // Stable choice throughout the conditions window; no per-tick randomness.
 const locationId=alternatives[hash(worldId,actorId,Math.floor(cityMs/(6*H)),parent)%alternatives.length];
 return {...routine,locationId,parentLocationId:null,scheduledZoneId:null,cityConditionReason:closed?"service_pause":"rain"};
}
