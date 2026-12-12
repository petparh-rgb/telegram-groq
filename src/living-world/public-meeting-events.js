import {groupPlanId,resolvePublicGroupPlans} from "../city-group-plans.js";
import {getCityLocation} from "../city-navigation.js";

const sameIds=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every(id=>a.includes(id));
export const dialogueKey=(worldId,id)=>"lw-public-dialogue:"+worldId+":"+id;
export const attendanceKey=(worldId,id)=>"lw-public-attendance:"+worldId+":"+id;

export const dialoguePrefix="Разговор на согласованной публичной встрече: ";

export function meetingEventSaved(row,savedRows){
 const matches=savedRows.filter(saved=>saved?.event_key===row.event_key);
 const [saved]=matches;
 return matches.length===1&&saved.world_id===row.world_id&&saved.source_story_id===row.source_story_id&&
  saved.event_type==="offscreen"&&saved.description===row.description&&
  Date.parse(saved.occurred_at)===Date.parse(row.occurred_at)&&
  sameIds(saved.participant_ids,row.participant_ids)&&sameIds(saved.known_by,row.participant_ids);
}

// Read by agreement, independently of the 40 most recent events. A write
// may survive a failed world-state checkpoint and a long provider backoff.
export async function readMeetingEvents(db,worldId,plans,evidence,cityNow){
 const keys=new Set();
 for(const plan of plans){
  if(plan.activity==="interview"||Date.parse(plan.ends_at)>cityNow)continue;
  const id=groupPlanId(plan);
  if(!evidence?.some(p=>p.plan_id===id))continue;
  keys.add(dialogueKey(worldId,id));
  keys.add(attendanceKey(worldId,id));
 }
 if(!keys.size)return [];
 const rows=await db("bot_world_events",{
  world_id:"eq."+worldId,event_key:"in.("+[...keys].map(k=>JSON.stringify(k)).join(",")+")",
  select:"world_id,event_key,event_type,participant_ids,known_by,description,occurred_at",
  limit:String(keys.size)
 });
 return rows.filter(row=>row.world_id===worldId&&keys.has(row.event_key));
}

// Ordinary provider events must not bypass the proof required of a structured
// conversation. Keep unrelated events, including individual activity, intact.
export function filterMeetingEvents({events,plans,decisions,evidence,cityNow,cityAt,meetingRows}){
 const claims=Array.isArray(decisions)?decisions.slice(0,16):[];
 return events.filter(event=>{
  const at=cityAt(event);
  const links=claims.filter(d=>typeof d?.event_description==="string"&&d.event_description.trim()===event.description);
  const matches=plans.filter(plan=>links.some(d=>d.plan_id===groupPlanId(plan))||
   sameIds(event.participant_ids,plan.participant_ids)&&at>=Date.parse(plan.starts_at)&&at<Date.parse(plan.ends_at));
  if(!matches.length)return !links.length&&event.plan_id==null;
  if(matches.length!==1||links.length>1)return false;
  const [plan]=matches,id=groupPlanId(plan);
  if(event.plan_id!=null&&event.plan_id!==id)return false;
  if(meetingRows.some(e=>e.event_key.endsWith(":"+id)))return false;
  const proof=evidence.find(p=>p.plan_id===id);
  return proof&&(!links.length||links[0].plan_id===id&&links[0].status==="completed")&&
   Date.parse(plan.ends_at)<=cityNow&&at>=Date.parse(proof.observed_city_at)&&at<Date.parse(plan.ends_at)&&
   sameIds(event.participant_ids,plan.participant_ids)&&sameIds(event.known_by,plan.participant_ids)&&
   (event.location_id==null||event.location_id===plan.location_id);
 });
}

// A diary can retain observed attendance even when the provider supplies no
// speech. This fact is never evidence of a completed activity or a mood change.
export function attendanceRows({worldId,storyId,plans,evidence,characters,cityNow,events,cityAt}){
 const rows=[];
 for(const plan of plans){
  if(plan.activity==="interview"||Date.parse(plan.ends_at)>cityNow)continue;
  const id=groupPlanId(plan),proof=evidence.find(p=>p.plan_id===id);
  if(!proof||!Number.isFinite(Date.parse(proof.recorded_at)))continue;
  const ids=plan.participant_ids,eventKey=attendanceKey(worldId,id);
  if(events.some(e=>e.event_key===dialogueKey(worldId,id)||e.event_key===eventKey||
    e.event_type==="offscreen"&&!e.event_key?.startsWith("lw-public-")&&sameIds(e.participant_ids,ids)&&sameIds(e.known_by,ids)&&
    cityAt(e)>=Date.parse(proof.observed_city_at)&&cityAt(e)<Date.parse(plan.ends_at)))continue;
  const names=ids.map(id=>String(characters.find(c=>String(c.id)===id)?.name||"Житель").replace(/[\r\n]/gu," ").slice(0,60));
  rows.push({world_id:worldId,source_story_id:storyId,event_key:eventKey,event_type:"offscreen",
   occurred_at:proof.recorded_at,description:names.join(", ")+" одновременно находились в «"+getCityLocation(plan.location_id).name+"» ("+proof.observed_city_at+", время города).",
   participant_ids:[...ids],known_by:[...ids],importance:1});
 }
 return rows;
}

// The dialogue key binds the exact place, interval, activity and attendees.
// Only a persisted row may close the plan, including on a checkpoint retry.
// Do not round-trip the dialogue time through a compressed replay clock.
export function resolveRecordedMeetings({worldId,plans,decisions,events,evidence,cityNow,cityAt}){
 const ordinary=events.filter(e=>(e.world_id==null||e.world_id===worldId)&&
   Number.isFinite(Date.parse(e.occurred_at))&&e.event_type==="offscreen"&&!e.event_key?.startsWith("lw-public-"))
  .map(e=>({...e,occurred_at:new Date(cityAt(e)).toISOString()}));
 const results=resolvePublicGroupPlans(plans,decisions,ordinary,new Date(cityNow),{presenceEvidence:evidence});
 for(const result of results){
  if(result.activity==="interview"||!evidence?.some(p=>p.plan_id===result.plan_id))continue;
  const rows=events.filter(e=>e.event_key===dialogueKey(worldId,result.plan_id));
  const [row]=rows;
  if(rows.length===1&&Number.isFinite(Date.parse(row.occurred_at))&&row.world_id===worldId&&row.event_type==="offscreen"&&
     sameIds(row.participant_ids,result.participant_ids)&&sameIds(row.known_by,result.participant_ids)&&
     typeof row.description==="string"&&row.description.startsWith(dialoguePrefix))
   result.status="completed";
 }
 return results;
}
