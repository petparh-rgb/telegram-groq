import { createHash } from "node:crypto";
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

// A stable ID identifies the agreement, not the actual event. Do not copy
// private event descriptions into the calendar's public result history.
export function groupPlanId(plan){
  return createHash("sha256").update(JSON.stringify([plan.participant_ids.slice().sort(),plan.location_id,plan.activity,plan.starts_at,plan.ends_at])).digest("hex").slice(0,32);
}
const resultStates=new Set(["completed","cancelled","unconfirmed"]);
export function resolvePublicGroupPlans(plans,decisions,events,now=new Date()){
  const output=[];
  const nowMs=now.getTime();
  const candidates=Array.isArray(decisions)?decisions.slice(0,16):[];
  for(const plan of plans||[]){
    if(Date.parse(plan.ends_at)>nowMs)continue;
    const planId=groupPlanId(plan);
    const matches=candidates.filter(d=>d?.plan_id===planId);
    const decision=matches.length===1?matches[0]:null;
    let status="unconfirmed";
    let eventKey;
    if(decision?.status==="cancelled")status="cancelled";
    if(decision?.status==="completed"&&typeof decision.event_description==="string"&&decision.event_description.trim()){
      const expected=plan.participant_ids.slice().sort().join("|");
      const event=(events||[]).find(e=>{
        const occurred=Date.parse(e.occurred_at);
        return e.description===decision.event_description.trim()
          &&Array.isArray(e.participant_ids)&&[...new Set(e.participant_ids)].sort().join("|")===expected
          &&Number.isFinite(occurred)&&occurred>=Date.parse(plan.starts_at)&&occurred<=Date.parse(plan.ends_at);
      });
      if (event) {
        status = "completed";
        eventKey = event.event_key;
      }
    }
    output.push({...plan,plan_id:planId,status,resolved_at:now.toISOString(),
      ...(typeof eventKey === "string" ? { confirmed_event_key: eventKey } : {})});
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
    const plan=validatePlan(row,roster,end,true,end-DAY);
    if(!plan)continue;
    const id=groupPlanId(plan);
    if(row.plan_id!==id||output.has(id))continue;
    output.set(id,{...plan,plan_id:id,status:row.status,resolved_at:new Date(resolved).toISOString(),
      ...(row.status === "completed" && typeof row.confirmed_event_key === "string" && row.confirmed_event_key.length <= 256
        ? { confirmed_event_key: row.confirmed_event_key } : {})});
  }
  return [...output.values()].sort((a,b)=>b.resolved_at.localeCompare(a.resolved_at)).slice(0,40);
}
export function projectPublicPlanResults(raw,characters,now=new Date(),storyState={}){
  const occupied=new Set((storyState.occupiedIds||[]).map(String));
  if(storyState.uncertain||(storyState.active&&!occupied.size))return [];
  const names=new Map((characters||[]).filter(adult).map(c=>[String(c.id),String(c.name)]));
  return mergePublicPlanResults(raw,[],characters,now)
    .filter(p=>now.getTime()-Date.parse(p.ends_at)<=DAY&&!p.participant_ids.some(id=>occupied.has(id)))
    .slice(0,8).flatMap(p=>p.participant_ids.map(id=>({
      characterId:id,name:names.get(id),locationName:getCityLocation(p.location_id).name,
      activity:ACTIVITIES[p.activity],startsAt:p.starts_at,endsAt:p.ends_at,
      kind:"group_result",status:p.status,companions:p.participant_ids.filter(other=>other!==id).map(other=>names.get(other))
    })));
}

// Only actual attendees remember the public fact that a meeting took place.
// Conversation details continue to come from the knowledge-scoped event ledger.
export function readCharacterMeetingMemories(raw, characterId) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 40).filter(plan => {
    const ids = plan?.participant_ids;
    return plan?.status === "completed" && typeof plan.confirmed_event_key === "string"
      && plan.confirmed_event_key.length > 0 && Array.isArray(ids)
      && ids.length >= 2 && ids.length <= 4 && ids.every(id => typeof id === "string")
      && ids.includes(String(characterId))
      && SOCIAL_PLACES.includes(plan.location_id)
      && allowedActivities[plan.location_id].includes(plan.activity)
      && Number.isFinite(date(plan.starts_at)) && Number.isFinite(date(plan.ends_at))
      && plan.plan_id === groupPlanId(plan);
  }).slice(0, 4).map(plan => ({
    companions: plan.participant_ids.filter(id => id !== String(characterId)),
    location: getCityLocation(plan.location_id).name,
    activity: ACTIVITIES[plan.activity],
    startsAt: plan.starts_at,
  }));
}
