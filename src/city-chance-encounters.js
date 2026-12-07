import {createHash} from "node:crypto";
import {getCityRoutine} from "./city-routines.js";
import {SOCIAL_PLACES} from "./city-group-plans.js";
import {normalizeResidentInitiative} from "./city-initiative.js";
import {buildFamiliarityWeights} from "./living-world/resident-social-experience.js";
import {buildEmotionalPreferenceWeights} from "./living-world/resident-emotional-memory.js";
const HOUR=3600000, COOLDOWN=6*HOUR, RETENTION=7*24*HOUR;
const adult=c=>c?.id!=null&&/^\d+$/.test(String(c.age).trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name||"").trim().toLocaleLowerCase("ru-RU")!=="макс";
const pairKey=ids=>JSON.stringify(ids.slice().sort());
const rank=(seed,key)=>createHash("sha256").update(seed+"|"+key).digest("hex");
const metric=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100?Number(v):null;
// Directional relationship values only influence the internal selection.
// Never expose relationship scores, history or private details to the central model.
export function buildEncounterWeights(rows,characters){
 const roster=new Set((characters||[]).filter(adult).map(c=>String(c.id)));
 const weights=new Map(),seen=new Set();
 for(const row of Array.isArray(rows)?rows:[]){
   const a=String(row.character_id||""),b=String(row.target_character_id||"");
   if(a===b||!roster.has(a)||!roster.has(b))continue;
   const directed=JSON.stringify([a,b]);
   if(seen.has(directed))continue;seen.add(directed);
   const trust=metric(row.trust),affection=metric(row.affection),tension=metric(row.tension);
   if(trust===null&&affection===null&&tension===null)continue;
   const key=pairKey([a,b]);
   const score=((trust??50)-50)*0.004+((affection??50)-50)*0.004-((tension??0)*0.003);
   weights.set(key,(weights.get(key)||0)+score);
 }
 return weights;
}
// Internal readiness signal, separate from relationship preferences and
// attendance. Missing or future need snapshots are neutral.
export function buildSocialReadinessWeights(characters,needsById,cityMs){
 const weights=new Map();
 if(!Number.isFinite(cityMs)||!Array.isArray(characters))return weights;
 for(const c of characters.filter(adult).slice(0,100)){
  const id=String(c.id),raw=needsById&&Object.hasOwn(needsById,id)?needsById[id]:null;
  const initiative=(normalizeResidentInitiative(c.initiative)-8)*.015;
  const valid=raw?.version===1&&Number.isSafeInteger(raw.updatedAt)&&raw.updatedAt>=0&&raw.updatedAt<=cityMs&&cityMs-raw.updatedAt<=24*HOUR&&["rest","recreation","social"].every(k=>typeof raw[k]==="number"&&metric(raw[k])!==null);
  const state=valid?Math.max(-.12,Math.min(.12,(raw.social-50)*.0025-Math.max(0,raw.rest-65)*.003)):0;
  weights.set(id,Math.max(-.22,Math.min(.16,state+initiative)));
 }
 return weights;
}
const weightedRank=(seed,key,weights,readiness,ids,familiarity,emotional)=>{
 const value=parseInt(rank(seed,key).slice(0,12),16)/0x1000000000000;
 const social=Math.max(-.2,Math.min(.2,ids.reduce((sum,id)=>sum+(readiness.get(id)||0),0)));
 return value-Math.max(-0.4,Math.min(0.4,weights.get(key)||0))-social-(familiarity.get(key)||0)-(emotional.get(key)||0);
};
// Opportunities are derived from overlapping forecast leisure intervals,
// NOT an assertion that the two people were actually present or interacted.
export function buildChanceEncounters({characters,from,to,occupiedIds=[],plans=[],cooldowns={},relationshipRows=[],needsById=null,socialExperience=null,emotionalMemory=null,worldId=null,realMs=null,seed=""}){
 const start=Date.parse(from),end=Date.parse(to);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end)return {opportunities:[],cooldowns:{}};
 const occupied=new Set(occupiedIds.map(String));
 const roster=[...new Map((characters||[]).filter(adult).filter(c=>!occupied.has(String(c.id))).map(c=>[String(c.id),c])).values()].slice(0,100);
 const recent=Object.fromEntries(Object.entries(cooldowns&&typeof cooldowns==="object"?cooldowns:{}).filter(([key,value])=>{
   const at=Date.parse(value);return key.length<=200&&Number.isFinite(at)&&at<=end&&end-at<RETENTION;
 }));
 const candidates=new Map();
 // Only the most recent 12 hours. The schedule changes at whole UTC hours.
 for(let time=Math.max(start,end-12*HOUR);time<end;time=Math.min(end,(Math.floor(time/HOUR)+1)*HOUR)){
   const until=Math.min(end,(Math.floor(time/HOUR)+1)*HOUR);
   if(until-time<15*60000)continue;
   const places=new Map();
   for(const c of roster){
     const routine=getCityRoutine(c,new Date(time)),id=String(c.id);
     if(!SOCIAL_PLACES.includes(routine?.locationId)||routine?.activity!=="Свободное время")continue;
     if(plans.some(p=>p.participant_ids?.includes(id)&&Date.parse(p.starts_at)<until&&Date.parse(p.ends_at)>time))continue;
     const list=places.get(routine.locationId)||[];list.push(id);places.set(routine.locationId,list);
   }
   for(const [locationId,ids] of places){
     for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
       const participant_ids=[ids[i],ids[j]].sort(),key=pairKey(participant_ids);
       const last=Date.parse(recent[key]||"");
       if(Number.isFinite(last)&&end-last<COOLDOWN)continue;
       candidates.set(key,{participant_ids,location_id:locationId,starts_at:new Date(time).toISOString(),ends_at:new Date(until).toISOString(),basis:"schedule_overlap"});
     }
   }
 }
 const opportunities=[],used=new Set(),weights=buildEncounterWeights(relationshipRows,roster);
 const readiness=buildSocialReadinessWeights(roster,needsById,start);
 const familiarity=buildFamiliarityWeights({experience:socialExperience,characters:roster,worldId,realMs});
 const emotional=buildEmotionalPreferenceWeights({memory:emotionalMemory,characters:roster,worldId,realMs});
 for(const [key,candidate] of [...candidates].sort((a,b)=>weightedRank(seed,a[0],weights,readiness,a[1].participant_ids,familiarity,emotional)-weightedRank(seed,b[0],weights,readiness,b[1].participant_ids,familiarity,emotional)||a[0].localeCompare(b[0]))){
   if(opportunities.length>=3)break;
   if(candidate.participant_ids.some(id=>used.has(id)))continue;
   opportunities.push(candidate);candidate.participant_ids.forEach(id=>used.add(id));
   recent[key]=new Date(end).toISOString();
 }
 return {opportunities,cooldowns:recent};
}
