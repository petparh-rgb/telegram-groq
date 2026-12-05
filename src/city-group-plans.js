import { getCityLocation } from "./city-navigation.js";
import { getCityRoutine } from "./city-routines.js";

const HOUR=3600000, DAY=24*HOUR;
export const SOCIAL_PLACES=Object.freeze(["cafe","park","waterfront","restaurant","mall"]);
const ACTIVITIES=Object.freeze({coffee:"Встреча за кофе",walk:"Совместная прогулка",meal:"Совместный обед или ужин",shopping:"Совместные покупки"});
const allowedActivities=Object.freeze({cafe:["coffee","meal"],park:["walk"],waterfront:["walk"],restaurant:["meal"],mall:["shopping","coffee"]});
const adult=c=>c?.id!=null&&/^\d+$/.test(String(c.age).trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name||"").trim().toLocaleLowerCase("ru-RU")!=="макс";
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v)?Date.parse(v):NaN;

function validatePlan(raw,roster,now,allowStarted=false,allowEndedSince=null){
  if(!raw||!Array.isArray(raw.participant_ids)||raw.participant_ids.length<2||raw.participant_ids.length>4)return null;
  const ids=[...new Set(raw.participant_ids.filter(id=>typeof id==="string"&&roster.has(id)))].sort();
  if(ids.length!==raw.participant_ids.length)return null;
  if(!SOCIAL_PLACES.includes(raw.location_id)||!allowedActivities[raw.location_id].includes(raw.activity))return null;
  const start=date(raw.starts_at),end=date(raw.ends_at);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||end-start<30*60000||end-start>2*HOUR)return null;
  if(start<now-(allowStarted?DAY:0)||end>now+DAY||(end<=now&&(allowEndedSince===null||end<=allowEndedSince)))return null;
  // Do not schedule social meetings during known work or training. Sample
  // each routine boundary as well as the actual start of the proposed plan.
  for(const id of ids){
    for(let time=start;time<end;time=Math.min(end,(Math.floor(time/HOUR)+1)*HOUR)){
      const routine=getCityRoutine(roster.get(id),new Date(time));
      if(routine?.locationId&&routine.activity!=="Свободное время")return null;
    }
  }
  return {participant_ids:ids,location_id:raw.location_id,activity:raw.activity,starts_at:new Date(start).toISOString(),ends_at:new Date(end).toISOString()};
}
const overlaps=(a,b)=>a.starts_at<b.ends_at&&b.starts_at<a.ends_at&&a.participant_ids.some(id=>b.participant_ids.includes(id));

export function readPublicGroupPlans(raw,characters,now=new Date(),allowEndedSince=null){
  const roster=new Map((characters||[]).filter(adult).map(c=>[String(c.id),c]));
  const output=[];
  for(const item of Array.isArray(raw)?raw.slice(0,12):[]){
    const plan=validatePlan(item,roster,now.getTime(),true,allowEndedSince);
    if(plan&&!output.some(old=>overlaps(old,plan)))output.push(plan);
  }
  return output.sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
}
export function mergePublicGroupPlans(previous,proposed,characters,now=new Date()){
  const roster=new Map((characters||[]).filter(adult).map(c=>[String(c.id),c]));
  const output=readPublicGroupPlans(previous,characters,now);
  let added=0;
  for(const item of Array.isArray(proposed)?proposed.slice(0,12):[]){
    if(output.length>=8||added>=3)break;
    const plan=validatePlan(item,roster,now.getTime());
    if(!plan||output.some(old=>overlaps(old,plan)))continue;
    output.push(plan);added++;
  }
  return output.sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
}
export function projectPublicGroupPlans(raw,characters,now=new Date(),storyState={}){
  const occupied=new Set((storyState.occupiedIds||[]).map(String));
  if(storyState.uncertain||(storyState.active&&!occupied.size))return [];
  const names=new Map((characters||[]).filter(adult).map(c=>[String(c.id),String(c.name)]));
  const rows=[];
  for(const plan of readPublicGroupPlans(raw,characters,now)){
    if(plan.participant_ids.some(id=>occupied.has(id)))continue;
    for(const id of plan.participant_ids){
      rows.push({characterId:id,name:names.get(id),locationName:getCityLocation(plan.location_id).name,
        activity:ACTIVITIES[plan.activity],startsAt:new Date(Math.max(now.getTime(),Date.parse(plan.starts_at))).toISOString(),
        endsAt:plan.ends_at,kind:"group_plan",companions:plan.participant_ids.filter(other=>other!==id).map(other=>names.get(other))});
    }
  }
  return rows;
}
