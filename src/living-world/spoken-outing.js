import {createHash} from "node:crypto";
import {getCityLocation} from "../city-navigation.js";
import {isNightClubOpen} from "../night-club.js";
const H=3600000;
const key=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,80}$/u.test(v)&&!["max","__player__","__proto__","prototype","constructor"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const lead=/^(?:я\s+)?(?:(?:сегодня|вечером|сейчас|потом)\s+)*(?:собираюсь|пойду|поеду|иду|еду|загляну)\s+(?:(?:сегодня|вечером|сейчас|потом)\s+)*в\s+(?:(?:ночной|танцевальный)\s+)?клуб(?:$|[\s,.!?])/iu;
const undo=/^(?:я\s+)?(?:не\s+(?:пойду|поеду|иду)|передумал[аи]?\s+идти)\s+в\s+(?:ночной\s+)?клуб(?:$|[\s,.!?])/iu;
const condition=/(?:^|[\s,])(?:если|может|возможно|наверное|подумаю|завтра|не уверен[а]?)(?:$|[\s,.!])/iu;
export function parseSpokenOuting(text){
 if(typeof text!=="string"||text.length>12_000)return null;
 let result=null;
 for(const raw of text.match(/[^\r\n.!?]+[.!?]*/gu)??[]){
  if(raw.includes("?"))continue;
  const s=raw.trim().replace(/^(?:[—–\-«“"*_]+\s*)+/u,"").replace(/[*_]+/gu,"");
  if(undo.test(s))result="cancel";
  else if(lead.test(s)&&!condition.test(" "+s+" "))result="plan";
 }
 return result;
}
const entries=(world,worldId)=>world?.living_world_spoken_outings?.worldId===worldId
 &&world.living_world_spoken_outings.version===1&&Array.isArray(world.living_world_spoken_outings.items)
 &&world.living_world_spoken_outings.items.length<=100?world.living_world_spoken_outings.items:[];
const valid=r=>key(r?.actorId)&&key(r?.sourceId)&&r.locationId==="nightclub"&&time(r.createdAt)&&time(r.opensAt)&&time(r.endsAt)
 &&r.createdAt<=r.opensAt&&r.endsAt>r.opensAt;
function due(cityMs){
 const d=new Date(cityMs),h=d.getUTCHours();
 const day=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());
 return isNightClubOpen(d)
   ?{opensAt:cityMs,endsAt:day+(h<6?6:30)*H}
   :{opensAt:day+22*H,endsAt:day+30*H};
}
function write(world,worldId,items){
 return {...world,living_world_spoken_outings:{version:1,worldId,items:items.slice(-100)}};
}
export function storeSpokenOutings({world,worldId,roster,replies,sourceId,cityMs}={}){
 if(!world||!key(worldId)||!key(sourceId)||!time(cityMs)||!Array.isArray(roster)||roster.length>100||!Array.isArray(replies))return world;
 const adults=new Set(roster.filter(p=>key(String(p?.id))&&Number(p.age)>=18&&Number(p.age)<=120&&String(p.name??"").toLocaleLowerCase("ru-RU")!=="макс").map(p=>String(p.id)));
 let items=entries(world,worldId).filter(valid),changed=false;
 for(const p of replies.slice(0,40)){
  const actorId=String(p?.character?.id??"");
  if(!adults.has(actorId))continue;
  const action=parseSpokenOuting(p.answer),old=items.find(r=>r.actorId===actorId);
  if(!action||old?.sourceId===sourceId||old&&old.createdAt>cityMs||action==="cancel"&&old?.status!=="planned")continue;
  if(action==="plan"&&old?.status==="planned"&&cityMs<old.endsAt)continue;
  const row=action==="cancel"?{...old,sourceId,status:"cancelled",finishedAt:cityMs}
   :{id:createHash("sha256").update(worldId+":"+sourceId+":"+actorId).digest("hex").slice(0,24),sourceId,actorId,locationId:"nightclub",status:"planned",createdAt:cityMs,...due(cityMs)};
  items=[...items.filter(r=>r.actorId!==actorId),row];
  changed=true;
 }
 return changed?write(world,worldId,items):world;
}
export function spokenOutingObjective(world,worldId,actorId,cityMs){
 const p=entries(world,worldId).find(r=>valid(r)&&r.actorId===actorId&&r.status==="planned"&&r.opensAt<=cityMs&&cityMs<r.endsAt);
 return p&&isNightClubOpen(new Date(cityMs))?{locationId:p.locationId,activity:"Идёт в ночной клуб по своему плану",outingId:p.id}:null;
}
export function spokenOutingWorkDue(world,worldId,cityMs){
 return entries(world,worldId).some(p=>valid(p)&&p.status==="planned"&&p.opensAt<=cityMs);
}
export function settleSpokenOutings(world,worldId,cityMs){
 const old=entries(world,worldId),journal=world?.living_world_execution?.journal??[];
 let changed=false;
 const items=old.map(p=>{
  if(!valid(p)||p.status!=="planned")return p;
  const a=journal.find(e=>e.worldId===worldId&&e.actorId===p.actorId&&e.type==="arrive"&&e.locationId===p.locationId&&e.cityMs>=p.opensAt&&e.cityMs<p.endsAt);
  if(!a&&cityMs<p.endsAt)return p;
  changed=true;return {...p,status:a?"arrived":"missed",finishedAt:a?.cityMs??p.endsAt,...(a?{arrivalId:a.id}:{})};
 });
 return changed?write(world,worldId,items):world;
}
export function readSpokenOutingPlan(world,worldId,actorId,cityMs){
 const p=entries(world,worldId).find(r=>valid(r)&&r.actorId===actorId&&r.status==="planned"&&r.endsAt>cityMs);
 return p?{id:p.id,location:getCityLocation(p.locationId).name,opensAt:p.opensAt}:null;
}
