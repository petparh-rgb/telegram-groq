// Fictional simulation signals, not health measurements. A schedule or a
// journey is never evidence that a resident has satisfied a need.
const HOUR=3600000;
const rates=Object.freeze({rest:3,recreation:2,social:2});
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const valid=v=>Number.isFinite(v)&&v>=0&&v<=100;
const clamp=v=>Math.round(Math.max(0,Math.min(100,v))*100)/100;
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс";
function read(raw){
 if(raw?.version!==1||!time(raw.updatedAt)||!Object.keys(rates).every(k=>valid(raw[k])))return null;
 return {version:1,updatedAt:raw.updatedAt,rest:raw.rest,recreation:raw.recreation,social:raw.social};
}
export function projectDailyNeeds(raw,cityMs,{occupied=false}={}){
 if(!time(cityMs))return null;
 const old=read(raw);
 if(!old)return occupied?null:{version:1,updatedAt:cityMs,rest:30,recreation:30,social:30};
 if(cityMs<=old.updatedAt)return old;
 const hours=occupied?0:Math.min(24,(cityMs-old.updatedAt)/HOUR);
 return {version:1,updatedAt:cityMs,...Object.fromEntries(Object.entries(rates).map(([k,rate])=>[k,clamp(old[k]+rate*hours)]))};
}
export function describeDailyNeeds(raw,cityMs,options){
 const state=projectDailyNeeds(raw,cityMs,options);
 return state?{energy:clamp(100-state.rest),rest:state.rest,recreation:state.recreation,social:state.social}:null;
}
// The existing event writer returns inserted rows, not duplicates. Limit each
// need to a single relief per checkpoint. A retry may omit relief, never
// grant it twice for the same inserted event.
export function advanceDailyNeeds({previous,characters,occupiedIds=[],cityMs,realStart,realEnd,savedRows,proposals,worldId,runKey}={}){
 const source=previous&&typeof previous==="object"&&!Array.isArray(previous)?previous:{};
 if(!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return source;
 const occupied=new Set(occupiedIds.map(String));
 const result=Object.create(null),eligible=new Set();
 const roster=characters.filter(adult).slice(0,100);
 for(const c of roster){
  const id=String(c.id),raw=Object.hasOwn(source,id)?source[id]:undefined,old=read(raw);
  const state=projectDailyNeeds(raw,cityMs,{occupied:occupied.has(id)});
  if(state)result[id]=state;
  if(state&&!occupied.has(id)&&(!old||cityMs>old.updatedAt))eligible.add(id);
 }
 if(!key(worldId)||typeof runKey!=="string"||!Number.isFinite(realStart)||!Number.isFinite(realEnd)||realStart>realEnd||!Array.isArray(savedRows))return result;
 const events=savedRows.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&typeof e.event_key==="string"&&typeof e.description==="string"&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realEnd&&Array.isArray(e.participant_ids)&&e.participant_ids.length>0&&new Set(e.participant_ids).size===e.participant_ids.length&&Array.isArray(e.known_by)&&e.known_by.length===e.participant_ids.length&&e.participant_ids.every(id=>e.known_by.includes(id)));
 const used=new Set();
 const relieve=(id,need,amount)=>{
  const k=id+"|"+need;
  if(!eligible.has(id)||used.has(k))return;
  used.add(k);result[id][need]=clamp(result[id][need]-amount);
 };
 for(const e of events){
  if(e.event_key.startsWith("lw-public-dialogue:"+worldId+":")&&/^[a-f0-9]{32}$/.test(e.event_key.split(":").at(-1))&&e.participant_ids.length>=2&&e.participant_ids.length<=4&&e.participant_ids.every(id=>eligible.has(id))&&events.filter(r=>r.event_key===e.event_key).length===1)
   for(const id of e.participant_ids)relieve(id,"social",15);
 }
 const entries=Array.isArray(proposals)?proposals.slice(0,24):[];
 for(const p of entries){
  if(!eligible.has(p?.actor_id)||!["rest","recreation"].includes(p.need)||typeof p.event_description!=="string"||!p.event_description.trim())continue;
  if(entries.filter(x=>x?.actor_id===p.actor_id&&x.need===p.need).length!==1)continue;
  const matches=events.filter(e=>e.event_key.startsWith(runKey+":event:")&&e.description===p.event_description.trim()&&e.participant_ids.length===1&&e.participant_ids[0]===p.actor_id);
  if(matches.length===1)relieve(p.actor_id,p.need,p.need==="rest"?20:15);
 }
 return result;
}
