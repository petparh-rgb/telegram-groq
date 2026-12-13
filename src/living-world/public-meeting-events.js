import {isDeepStrictEqual} from "node:util";
import {groupPlanId,resolvePublicGroupPlans} from "../city-group-plans.js";
import {getCityLocation} from "../city-navigation.js";

const sameIds=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every(id=>a.includes(id));
export const dialogueKey=(worldId,id)=>"lw-public-dialogue:"+worldId+":"+id;
export const activityKey=(worldId,id)=>"lw-public-activity:"+worldId+":"+id;
export const attendanceKey=(worldId,id)=>"lw-public-attendance:"+worldId+":"+id;

export const dialoguePrefix="Разговор на согласованной публичной встрече: ";

export function meetingEventSaved(row,savedRows){
 const matches=savedRows.filter(saved=>saved?.event_key===row.event_key);
 const [saved]=matches;
 return matches.length===1&&saved.world_id===row.world_id&&saved.source_story_id===row.source_story_id&&
  saved.event_type==="offscreen"&&saved.description===row.description&&
  isDeepStrictEqual(saved.city_meeting??null,row.city_meeting??null)&&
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
  keys.add(activityKey(worldId,id));
  keys.add(dialogueKey(worldId,id));
  keys.add(attendanceKey(worldId,id));
 }
 if(!keys.size)return [];
 const all=[...keys],rows=[];
 // Keep PostgREST query strings bounded even across a long clock skip.
 for(let i=0;i<all.length;i+=36){
  const batch=all.slice(i,i+36);
  const found=await db("bot_world_events",{
   world_id:"eq."+worldId,event_key:"in.("+batch.map(k=>JSON.stringify(k)).join(",")+")",
   select:"world_id,source_story_id,event_key,event_type,participant_ids,known_by,description,occurred_at,city_meeting",
   limit:String(batch.length)
  });
  rows.push(...found.filter(row=>row.world_id===worldId&&batch.includes(row.event_key)));
 }
 return rows;
}

// Ordinary events have a separate set of numerical changes from dialogue.
// Validate on write and recovery. No provider-authored reasons or role flags
// are needed to replay the original change.
const deltaFields=["trust","affection","tension","sexual_attraction"];
function activityChanges(changes,ids){
 const proposals=Array.isArray(changes)?changes.slice(0,20):[];
 const result=[];
 for(const change of proposals){
  const {character_id:a,target_character_id:b}=change??{};
  if(a===b||!ids.includes(a)||!ids.includes(b)||
     proposals.filter(c=>c?.character_id===a&&c.target_character_id===b).length!==1||
     !deltaFields.every(k=>Number.isInteger(change[k])&&Math.abs(change[k])<=5)||
     !deltaFields.some(k=>change[k]!==0))continue;
  result.push({character_id:a,target_character_id:b,...Object.fromEntries(deltaFields.map(k=>[k,change[k]]))});
 }
 return result;
}

// Persist an ordinary, verified result under the agreement identity. Indexes
// in a new model reply can change and the recent-event window can roll over.
export function bindMeetingActivities({worldId,plans,decisions,evidence,cityNow,events,rows,changes=[],occupiedIds=[]}){
 const timed=events.map(e=>({...e,occurred_at:new Date(cityNow-e.hours_ago*3600000).toISOString()}));
 const results=resolvePublicGroupPlans(plans,decisions,timed,new Date(cityNow),{presenceEvidence:evidence});
 for(const result of results){
  if(result.status!=="completed"||result.activity==="interview")continue;
  const decision=decisions.find(d=>d?.plan_id===result.plan_id);
  const index=timed.findIndex(e=>e.description===decision.event_description.trim()&&sameIds(e.participant_ids,result.participant_ids));
  if(index<0)continue;
  const proof=evidence.find(e=>e.plan_id===result.plan_id);
  rows[index].event_key=activityKey(worldId,result.plan_id);
  const effects=activityChanges(changes,result.participant_ids).filter(({character_id:a,target_character_id:b})=>
    !occupiedIds.includes(a)&&!occupiedIds.includes(b)&&
    events.filter(e=>e.participant_ids.includes(a)&&e.participant_ids.includes(b)).length===1);
  rows[index].city_meeting={version:1,plan_id:result.plan_id,city_ms:Date.parse(timed[index].occurred_at),
   observed_city_at:proof.observed_city_at,...(effects.length?{activity_relationships:effects}:{})};
 }
}

// The evidence is read again on retry. Do not trust a key alone, a row from
// another world, or a new interpretation from the next generation.
export function recordedActivity(row,worldId,plan,evidence){
 const id=groupPlanId(plan);
 const proof=evidence?.find(p=>p.plan_id===id);
 if(!proof||!row||row.world_id!==worldId||row.event_type!=="offscreen"||!Number.isFinite(Date.parse(row.occurred_at))||
    !sameIds(row.participant_ids,plan.participant_ids)||!sameIds(row.known_by,plan.participant_ids)||
    typeof row.description!=="string"||!row.description.trim())return false;
 const dialogue=row.event_key===dialogueKey(worldId,id)&&row.description.startsWith(dialoguePrefix);
 const meta=row.city_meeting;
 if(meta==null)return dialogue; // Older conversations had no recoverable effects.
 return (dialogue||row.event_key===activityKey(worldId,id))&&meta.version===1&&meta.plan_id===id&&
  proof.location_id===plan.location_id&&sameIds(proof.participant_ids,plan.participant_ids)&&
  meta.observed_city_at===proof.observed_city_at&&Date.parse(proof.observed_city_at)>=Date.parse(plan.starts_at)&&
  Number.isSafeInteger(meta.city_ms)&&meta.city_ms>=Date.parse(proof.observed_city_at)&&meta.city_ms<Date.parse(plan.ends_at);
}

export function persistedActivityChanges({worldId,plans,evidence,rows,occupiedIds=[]}){
 const relationships=[];
 for(const plan of plans){
  if(plan.activity==="interview")continue;
  const id=groupPlanId(plan),key=activityKey(worldId,id);
  const matches=rows.filter(e=>e.event_key===key||e.event_key===dialogueKey(worldId,id));
  if(matches.length!==1||matches[0].event_key!==key||!recordedActivity(matches[0],worldId,plan,evidence))continue;
  for(const change of activityChanges(matches[0].city_meeting.activity_relationships,plan.participant_ids)){
   if(occupiedIds.includes(change.character_id)||occupiedIds.includes(change.target_character_id))continue;
   relationships.push({...change,sourceEventKey:key,reason:"Последствие подтверждённой совместной встречи"});
  }
 }
 return relationships;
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
  if(plan.activity==="interview")return false;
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
  if(events.some(e=>e.event_key===dialogueKey(worldId,id)||e.event_key===activityKey(worldId,id)||e.event_key===eventKey||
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
  const rows=events.filter(e=>e.event_key===dialogueKey(worldId,result.plan_id)||e.event_key===activityKey(worldId,result.plan_id));
  if(rows.length===1&&recordedActivity(rows[0],worldId,result,evidence))result.status="completed";
 }
 return results;
}
