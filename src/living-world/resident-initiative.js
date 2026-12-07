// Optional choices, not evidence of action. All hard obligations stay with
// the existing executor; a choice cannot create a new leisure slot.
import {getCityRoutine,registeredRoutine} from "../city-routines.js";
import {readPublicGroupPlans} from "../city-group-plans.js";
import {summarizeLeisureHabits} from "./resident-leisure-habits.js";
import {readDevelopmentLocationWeights} from "./resident-development.js";
const HOUR=3600000,MAX=100;
const places=["cafe","park","waterfront","mall","restaurant"];
const choices=new Set([...places,"stay","default"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс";
const reasons=new Set(["interest","variety","quiet","convenience","change_of_mind"]);
function read(previous,worldId,cityMs){
 if(previous==null)return [];
 if(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>MAX)return null;
 const out=[],seen=new Set();
 for(const x of previous.items){
  if(x?.worldId!==worldId||!key(x.actorId)||seen.has(x.actorId)||!choices.has(x.choice)||!reasons.has(x.reason)||!time(x.chosenAt)||!time(x.until)||x.chosenAt>cityMs||x.until<=x.chosenAt||x.until-x.chosenAt>2*HOUR)return null;
  seen.add(x.actorId);out.push({worldId,actorId:x.actorId,choice:x.choice,reason:x.reason,chosenAt:x.chosenAt,until:x.until});
 }
 return out;
}
function optional(profile,at){
 const r=getCityRoutine(profile,new Date(at));
 return r?.activity==="Свободное время"&&places.includes(r.locationId)&&!registeredRoutine(profile,new Date(at))?r:null;
}
export function readInitiativeOptions({previous,characters,worldId,cityMs,realMs,occupiedIds=[],world}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return [];
 const old=read(previous,worldId,cityMs);
 if(!old)return [];
 const occupied=new Set(occupiedIds.map(String));
 const agreements=readPublicGroupPlans(world?.public_group_plans,characters,new Date(cityMs));
 const output=[];
 for(const profile of characters.filter(adult).slice(0,MAX)){
  const id=String(profile.id),r=optional(profile,cityMs);
  if(!r||occupied.has(id)||agreements.some(p=>p.participant_ids.includes(id)&&Date.parse(p.starts_at)<=cityMs&&cityMs<Date.parse(p.ends_at)))continue;
  const habits=summarizeLeisureHabits(world?.per_character?.[id]?.living_world_leisure_habits,cityMs);
  const weights=readDevelopmentLocationWeights({previous:world?.living_world_resident_development,actorId:id,worldId,realMs});
  const ranked=places.map(locationId=>({choice:locationId,habit_days:habits.find(h=>h.locationId===locationId)?.days||0,default:locationId===r.locationId,experience_weight:weights[locationId]||0})).sort((a,b)=>(b.habit_days+b.experience_weight)-(a.habit_days+a.experience_weight)||Number(b.default)-Number(a.default)||a.choice.localeCompare(b.choice));
  const active=old.find(x=>x.actorId===id&&x.until>cityMs);
  output.push({actor_id:id,options:[...ranked,{choice:"stay"},{choice:"default"}],current_choice:active?.choice??null,until:active?new Date(active.until).toISOString():null});
 }
 return output.slice(0,MAX);
}
export function advanceInitiative({previous,characters,worldId,cityMs,realMs,occupiedIds=[],world,proposals}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const rows=read(previous,worldId,cityMs);
 if(!rows)return previous;
 const roster=new Map(characters.filter(adult).map(c=>[String(c.id),c]));
 const options=new Map(readInitiativeOptions({previous,characters,worldId,cityMs,realMs,occupiedIds,world}).map(o=>[o.actor_id,o]));
 const existing=new Map(rows.filter(x=>x.until>cityMs&&roster.has(x.actorId)).map(x=>[x.actorId,x]));
 const candidates=Array.isArray(proposals)?proposals.slice(0,12):[];
 let added=0;
 for(const p of candidates){
  if(added>=4)break;
  const o=options.get(p?.actor_id);
  if(!o||!o.options.some(x=>x.choice===p.choice)||!reasons.has(p.reason)||candidates.filter(x=>x?.actor_id===p.actor_id).length!==1)continue;
  const old=existing.get(p.actor_id);
  if(old?.chosenAt===cityMs)continue;
  // Do not renew a choice simply because the model repeats it.
  if(old?.choice===p.choice)continue;
  let until=cityMs+2*HOUR;
  if(!time(until))continue;
  // End at the first routine boundary or upcoming committed meeting.
  const profile=roster.get(p.actor_id);
  for(let at=(Math.floor(cityMs/HOUR)+1)*HOUR;at<until;at+=HOUR){if(!optional(profile,at)){until=at;break;}}
  for(const meeting of readPublicGroupPlans(world?.public_group_plans,characters,new Date(cityMs))){
   const at=Date.parse(meeting.starts_at);
   if(meeting.participant_ids.includes(p.actor_id)&&at>cityMs)until=Math.min(until,at);
  }
  if(until<=cityMs)continue;
  existing.set(p.actor_id,{worldId,actorId:p.actor_id,choice:p.choice,reason:p.reason,chosenAt:cityMs,until});added++;
 }
 return {version:1,items:[...existing.values()].sort((a,b)=>a.actorId.localeCompare(b.actorId)).slice(0,MAX)};
}
export function readInitiativeChoices(previous,worldId,cityMs){
 if(!key(worldId)||!time(cityMs))return new Map();
 return new Map((read(previous,worldId,cityMs)||[]).filter(x=>x.until>cityMs).map(x=>[x.actorId,x]));
}
export function applyInitiativeRoutine(routine,{choice,cityMs,registered=false}={}){
 if(!routine||registered||routine.activity!=="Свободное время"||!places.includes(routine.parentLocationId||routine.locationId)||routine.meetingId||routine.needKind||routine.lifePlanId||routine.scheduledZoneId||!choice||!choices.has(choice.choice)||!time(cityMs)||!time(choice.chosenAt)||!time(choice.until)||cityMs<choice.chosenAt||cityMs>=choice.until||choice.choice==="default")return routine;
 // A decision to stay suppresses new dispatch only; an in-flight edge can
 // still arrive under the normal movement rules.
 if(choice.choice==="stay")return {...routine,initiativeStay:true,initiativeChoice:"stay",initiativeChosenAt:choice.chosenAt};
 return {...routine,locationId:choice.choice,parentLocationId:null,scheduledZoneId:null,initiativeChoice:choice.choice,initiativeChosenAt:choice.chosenAt};
}
