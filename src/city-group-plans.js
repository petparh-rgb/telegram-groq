import {ENCORE_ACTIVITY,ENCORE_LOCATION} from "./living-world/holiday-encore.js";
import { createHash } from "node:crypto";
import { getCityLocation } from "./city-navigation.js";
import { getCityZoneRoutine, nextCityRoutineBoundary } from "./city-routines.js";
import { isCityPublicAppointmentOpen } from "./city-public-meeting-hours.js";

const HOUR=3600000, DAY=24*HOUR;
export const SOCIAL_PLACES=Object.freeze(["gym","cafe","cafehall","cafewindow","cafepatio","park","waterfront","restaurant","resthall","restterrace","mall","nightclub","clubvip",ENCORE_LOCATION,"stripclub","stripclubvip"]);
const ACTIVITIES=Object.freeze({coffee:"Встреча за кофе",walk:"Совместная прогулка",meal:"Совместный обед или ужин",shopping:"Совместные покупки",workout:"Совместная тренировка",interview:"Интервью",[ENCORE_ACTIVITY]:"Повторный праздничный вечер"});
const allowedActivities=Object.freeze({gym:["workout"],cafe:["coffee","meal","interview"],cafehall:["coffee","meal"],cafewindow:["coffee","meal"],cafepatio:["coffee","meal"],park:["walk"],waterfront:["walk"],restaurant:["meal"],resthall:["meal"],restterrace:["meal"],mall:["shopping","coffee"],nightclub:["coffee"],[ENCORE_LOCATION]:[ENCORE_ACTIVITY],clubvip:["coffee"],stripclub:["coffee"],stripclubvip:["coffee"]});
export const isPublicPlanActivity=(location,activity)=>SOCIAL_PLACES.includes(location)&&allowedActivities[location].includes(activity);
const adult=c=>c?.id!=null&&/^\d+$/.test(String(c.age).trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name||"").trim().toLocaleLowerCase("ru-RU")!=="макс";
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v)?Date.parse(v):NaN;

function validatePlan(raw,roster,now,allowStarted=false,allowEndedSince=null,checkSchedule=true){
  if(!raw||!Array.isArray(raw.participant_ids)||raw.participant_ids.length<2||raw.participant_ids.length>4)return null;
  const ids=[...new Set(raw.participant_ids.filter(id=>typeof id==="string"&&roster.has(id)))].sort();
  if(ids.length!==raw.participant_ids.length)return null;
  if(!isPublicPlanActivity(raw.location_id,raw.activity))return null;
  const start=date(raw.starts_at),end=date(raw.ends_at);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||end-start<30*60000||end-start>2*HOUR)return null;
  if(!isCityPublicAppointmentOpen(raw.location_id,start,end))return null;
  if(start<now-(allowStarted?DAY:0)||end>now+DAY||(end<=now&&(allowEndedSince===null||end<=allowEndedSince)))return null;
  // Do not schedule social meetings during known work or training. Sample
  // each routine boundary as well as the actual start of the proposed plan.
  if(checkSchedule)for(const id of ids){
    for(let time=start;time<end;time=nextCityRoutineBoundary(time,end)){
      const routine=getCityZoneRoutine(roster.get(id),new Date(time));
      if(routine?.locationId&&routine.activity!=="Свободное время")return null;
    }
  }
  return {participant_ids:ids,location_id:raw.location_id,activity:raw.activity,starts_at:new Date(start).toISOString(),ends_at:new Date(end).toISOString()};
}
export function normalizePublicGroupPlan(raw,characters,now=new Date(),{checkSchedule=true}={}){
  const roster=new Map((characters||[]).filter(adult).map(c=>[String(c.id),c]));
  return validatePlan(raw,roster,now.getTime(),false,null,checkSchedule);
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
export function mergePublicGroupPlans(previous,proposed,characters,now=new Date(),{occupiedIds=[]}={}){
  const roster=new Map((characters||[]).filter(adult).map(c=>[String(c.id),c]));
  const output=readPublicGroupPlans(previous,characters,now);
  // Preserve valid existing agreements; only newly proposed plans are blocked.
  // The simulator must not negotiate on behalf of an occupied participant.
  if(!Array.isArray(occupiedIds))return output;
  const occupied=new Set(occupiedIds.map(String));
  let added=0;
  for(const item of Array.isArray(proposed)?proposed.slice(0,12):[]){
    if(output.length>=8||added>=3)break;
    const plan=validatePlan(item,roster,now.getTime());
    if(!plan||plan.participant_ids.some(id=>occupied.has(id))||output.some(old=>overlaps(old,plan)))continue;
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
        endsAt:plan.ends_at,kind:"group_plan",planId:groupPlanId(plan),companions:plan.participant_ids.filter(other=>other!==id).map(other=>names.get(other))});
    }
  }
  return rows;
}

// A stable ID identifies the agreement, not the actual event. Do not copy
// private event descriptions into the calendar's public result history.
export function groupPlanId(plan){
  return createHash("sha256").update(JSON.stringify([plan.participant_ids.slice().sort(),plan.location_id,plan.activity,plan.starts_at,plan.ends_at])).digest("hex").slice(0,32);
}
const resultStates=new Set(["completed","cancelled","unconfirmed"]);
export function resolvePublicGroupPlans(plans,decisions,events,now=new Date(),{presenceEvidence=null}={}){
  const output=[];
  const nowMs=now.getTime();
  const candidates=Array.isArray(decisions)?decisions.slice(0,16):[];
  for(const plan of plans||[]){
    if(Date.parse(plan.ends_at)>nowMs)continue;
    const planId=groupPlanId(plan);
    const matches=candidates.filter(d=>d?.plan_id===planId);
    const decision=matches.length===1?matches[0]:null;
    let status="unconfirmed";
    if(decision?.status==="cancelled")status="cancelled";
    if(decision?.status==="completed"&&typeof decision.event_description==="string"&&decision.event_description.trim()){
      const expected=JSON.stringify(plan.participant_ids.slice().sort());
      const proof=Array.isArray(presenceEvidence)?presenceEvidence.filter(e=>e?.plan_id===planId&&e.location_id===plan.location_id&&Array.isArray(e.participant_ids)&&JSON.stringify([...e.participant_ids].sort())===expected&&date(e.observed_city_at)>=date(plan.starts_at)&&date(e.observed_city_at)<date(plan.ends_at)):[];
      const confirmedAt=proof.length===1?date(proof[0].observed_city_at):NaN;
      const matches=(Array.isArray(events)?events:[]).filter(e=>{
        const occurred=Date.parse(e?.occurred_at);
        return e?.description===decision.event_description.trim()
          &&Array.isArray(e.participant_ids)&&e.participant_ids.every(id=>typeof id==="string")
          &&JSON.stringify(e.participant_ids.slice().sort())===expected
          &&Number.isFinite(occurred)&&occurred>=Date.parse(plan.starts_at)&&occurred<Date.parse(plan.ends_at)
          // Older persisted events may not carry a structured location.
          // Reject an explicit contradictory location, never infer one.
          &&(e.location_id==null||e.location_id===plan.location_id)
          &&(presenceEvidence===null||Number.isFinite(confirmedAt)&&occurred>=confirmedAt&&Array.isArray(e.known_by)&&JSON.stringify([...e.known_by].sort())===expected);
      });
      // Replaying the same persisted event is harmless; distinct matching
      // events are ambiguous. A missing event key is not a replay identity.
      const keys=new Set(matches.map(e=>e.event_key).filter(k=>typeof k==="string"&&k.trim()));
      const sameReplay=matches.length>1&&keys.size===1&&matches.every(e=>e.event_key===[...keys][0]&&e.occurred_at===matches[0].occurred_at&&e.location_id===matches[0].location_id);
      if(matches.length===1||sameReplay)status="completed";
    }
    output.push({...plan,plan_id:planId,status,resolved_at:now.toISOString()});
  }
  return output;
}
export function mergePublicPlanResults(previous,results,characters,now=new Date()){
  const roster=new Map((characters||[]).filter(adult).map(c=>[String(c.id),c]));
  const output=new Map(),timestamp=now.getTime();
  for(const row of [...(Array.isArray(previous)?previous.slice(0,40):[]),...(Array.isArray(results)?results:[])]){
    if(!row||!resultStates.has(row.status))continue;
    const resolved=date(row.resolved_at);
    if(!Number.isFinite(resolved)||resolved>timestamp||timestamp-resolved>7*DAY)continue;
    // Validate the historical interval against its original end time, not
    // today's forecast window.
    const end=date(row.ends_at);
    if(!Number.isFinite(end)||end>resolved||resolved-end>DAY)continue;
    // A later schedule edit cannot invalidate a previously recorded result.
    const plan=validatePlan(row,roster,end,true,end-DAY,false);
    if(!plan)continue;
    const id=groupPlanId(plan);
    if(row.plan_id!==id||output.has(id))continue;
    output.set(id,{...plan,plan_id:id,status:row.status,resolved_at:new Date(resolved).toISOString()});
  }
  return [...output.values()].sort((a,b)=>b.resolved_at.localeCompare(a.resolved_at)).slice(0,40);
}
export function projectPublicPlanResults(raw,characters,now=new Date(),storyState={},presence=[]){
  const occupied=new Set((storyState.occupiedIds||[]).map(String));
  if(storyState.uncertain||(storyState.active&&!occupied.size))return [];
  const names=new Map((characters||[]).filter(adult).map(c=>[String(c.id),String(c.name)]));
  const observed=new Map(presence.map(row=>[row.planId,row]));
  const hasPresence=p=>{
    const proof=observed.get(p.plan_id);
    return p.status==="unconfirmed"&&proof?.locationId===p.location_id&&proof.at===Date.parse(p.ends_at)
      &&p.participant_ids.length===2&&proof.hostId!==proof.guestId&&
      p.participant_ids.includes(proof.hostId)&&p.participant_ids.includes(proof.guestId);
  };
  return mergePublicPlanResults(raw,[],characters,now)
    .filter(p=>(now.getTime()-Date.parse(p.ends_at)<=DAY||hasPresence(p))&&!p.participant_ids.some(id=>occupied.has(id)))
    .slice(0,8).flatMap(p=>p.participant_ids.map(id=>({
      characterId:id,name:names.get(id),locationName:getCityLocation(p.location_id).name,
      activity:ACTIVITIES[p.activity],startsAt:p.starts_at,endsAt:p.ends_at,
      kind:"group_result",planId:p.plan_id,status:hasPresence(p)?"presence_confirmed":p.status,
      companions:p.participant_ids.filter(other=>other!==id).map(other=>names.get(other))
    })));
}
