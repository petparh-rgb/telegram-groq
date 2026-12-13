import {ENCORE_ACTIVITY,recordHolidayEncore,readOwnHolidayEncore} from "./holiday-encore.js";
import {readOwnNewYearArrivalMemory} from "./new-year-attendance.js";
import {readOwnNewYearToast} from "./new-year-toast.js";
import {readSpokenOutingPlan} from "./spoken-outing.js";
// Read existing world sources without duplicating conversations or asserting attendance.
// Public co-presence is narrower than a completed meeting.
import {getCityLocation,formatCityClock} from "../city-navigation.js";
import {isAgreedPublicPlan} from "./public-invitations-bridge.js";
import {readPublicGroupPlans,groupPlanId} from "../city-group-plans.js";
import {projectCityPlayerInvitations} from "../city-player-invitations.js";
import {projectWorldLocation,normalizePublicLocation,isPublicMovementLocation} from "../city-world-location.js";
import {readCityClock,cityTimeAt,cityClockPending} from "../city-clock.js";
import {isLiveResidentInTransit} from "./live-executor.js";
import {isResidentOriginPosition} from "./resident-origins.js";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const date=v=>typeof v==="string"?Date.parse(v):NaN;
const MAX_PRESENCE=128;
const ordinary={has:isPublicMovementLocation};
const age=v=>/^\d{1,3}$/.test(String(v??"").trim())&&Number(v)>=18&&Number(v)<=120;
const namesOf=roster=>new Map((Array.isArray(roster)?roster.slice(0,100):[]).filter(p=>key(String(p?.id??""))&&age(p.age)&&String(p.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс").map(p=>[String(p.id),String(p.name||"Житель").slice(0,80)]));
const statuses={completed:"завершён",declined:"отклонён",missed:"пропущен",cancelled:"отменён"};
const inScope=(e,worldId)=>e?.worldId===worldId&&key(e.id)&&time(e.cityMs)&&Number.isFinite(date(e.recordedAt));
export function observePublicPlanPresence({worldId,world,roster,realMs,cityMs}){
 const no={changed:false,world,observations:0};
 if(!key(worldId)||!world||!Array.isArray(roster)||roster.length>100||!time(realMs)||!time(cityMs)||cityClockPending(world)||world.pending_incoming_call)return no;
 const clock=readCityClock(world.city_clock),old=world.living_world_presence;
 if(clock?.paused)return no;
 if(old!=null&&(old.version!==1||!Array.isArray(old.events)||old.events.length>MAX_PRESENCE))return no;
 const events=(old?.events||[]).filter(e=>inScope(e,worldId)).slice(-MAX_PRESENCE);
 const seen=new Set(events.map(e=>e.id)),fresh=[];
 let remembered=world;
 for(const p of readPublicGroupPlans(world.public_group_plans,roster,new Date(cityMs))){
  if(!isAgreedPublicPlan(world,p,cityMs)||cityMs<date(p.starts_at)||cityMs>=date(p.ends_at)||!ordinary.has(p.location_id))continue;
  const id="presence-"+groupPlanId(p);
  if(seen.has(id))continue;
  const positions=p.participant_ids.map(actorId=>projectWorldLocation({world_state:world},actorId,new Date(realMs),isLiveResidentInTransit(world,actorId)));
  if(!positions.every(pos=>pos?.locationId===p.location_id))continue;
  if(p.participant_ids.some((actorId,i)=>isResidentOriginPosition(world,worldId,actorId,positions[i])))continue;
  const timestamps=positions.map(pos=>date(pos.observedAt));
  if(timestamps.some(at=>!Number.isFinite(at)||at>realMs||realMs-at>15*60000||(clock&&at<clock.realAnchorMs)))continue;
  const cityTimes=timestamps.map(at=>cityTimeAt(clock,at).getTime());
  const early=cityTimes.some(at=>at<date(p.starts_at));
  if(cityTimes.some(at=>at<date(p.starts_at)-30*60000||at>=date(p.ends_at)||at>cityMs))continue;
  // A shared checkpoint already establishes simultaneous observation.
  // Staggered observations require stronger evidence: every current position
  // must be backed by the latest committed arrival of that actor. A later
  // departure or cancellation invalidates that evidence.
  if(p.activity===ENCORE_ACTIVITY||early||new Set(timestamps).size>1){
   const journal=scopedEvents(world,worldId,realMs);
   const rawJournal=world.living_world_execution?.journal;
   if(!Array.isArray(rawJournal)||rawJournal.length>128)continue;
   const confirmed=p.participant_ids.every((actorId,i)=>{
    const moves=rawJournal.filter(e=>e?.worldId===worldId&&e.actorId===actorId&&["depart","arrive","cancel_journey"].includes(e.type));
    if(!moves.length||moves.some(e=>!Number.isSafeInteger(e.revision)||e.revision<1||e.id!=="lw-"+e.revision||!Number.isFinite(date(e.recordedAt))||date(e.recordedAt)>realMs))return false;
    const latest=moves.reduce((a,b)=>a.revision>b.revision?a:b);
    const matches=journal.filter(e=>e.id===latest.id);
    return matches.length===1&&latest.type==="arrive"&&latest.locationId===p.location_id&&
     date(latest.recordedAt)===timestamps[i]&&latest.cityMs===cityTimes[i]&&
     Array.isArray(latest.knownBy)&&latest.knownBy.length===1&&latest.knownBy[0]===actorId&&
     /^lw-[1-9]\d{0,15}$/.test(latest.tripId||"");
   });
   if(!confirmed)continue;
  }
  // A pre-start arrival becomes co-presence only at an actual check during
  // the agreed interval; keep the observation timestamp grounded in that check.
  const observedReal=early?realMs:Math.max(...timestamps);
  const observedCity=early?cityMs:cityTimeAt(clock,observedReal).getTime();
  fresh.push({id,worldId,type:"public_co_presence",cityMs:observedCity,recordedAt:new Date(observedReal).toISOString(),locationId:p.location_id,participantIds:p.participant_ids,knownBy:p.participant_ids});
  seen.add(id);
  if(p.activity===ENCORE_ACTIVITY)remembered=recordHolidayEncore(remembered,worldId,fresh.at(-1));
 }
 if(!fresh.length)return no;
 return {changed:true,observations:fresh.length,world:{...remembered,living_world_presence:{version:1,events:[...events,...fresh].slice(-MAX_PRESENCE)}}};
}
function scopedEvents(world,worldId,realMs){
 const entries=[...(Array.isArray(world?.living_world_execution?.journal)?world.living_world_execution.journal.slice(-128):[]),...(Array.isArray(world?.living_world_presence?.events)?world.living_world_presence.events.slice(-MAX_PRESENCE):[])];
 // Ignore identical replay records. A contradictory reuse of an event ID
 // is ambiguous; suppress both rather than letting array order choose a fact.
 const byId=new Map(),conflicts=new Set();
 for(const e of entries){
  if(!inScope(e,worldId)||date(e.recordedAt)>realMs)continue;
  const signature=JSON.stringify([e.type,e.actorId??null,e.cityMs,e.recordedAt,e.fromId??null,e.toId??null,e.locationId??null,
   Array.isArray(e.participantIds)?[...e.participantIds].sort():null,Array.isArray(e.knownBy)?[...e.knownBy].sort():null]);
  const prior=byId.get(e.id);
  if(!prior)byId.set(e.id,{event:e,signature});
  else if(prior.signature!==signature)conflicts.add(e.id);
 }
 return [...byId].filter(([id])=>!conflicts.has(id)).map(([,entry])=>entry.event);
}
function eventText(e,names,actorId=null){
 const who=id=>actorId===id?"Ты":names?.get(id)||"Житель";
 if(e.type==="depart"&&key(e.actorId)&&ordinary.has(e.fromId)&&ordinary.has(e.toId)&&Array.isArray(e.knownBy)&&e.knownBy.length===1&&e.knownBy[0]===e.actorId)
  return who(e.actorId)+": отправление из локации «"+getCityLocation(e.fromId).name+"» в «"+getCityLocation(e.toId).name+"».";
 if(e.type==="arrive"&&key(e.actorId)&&ordinary.has(e.locationId)&&Array.isArray(e.knownBy)&&e.knownBy.length===1&&e.knownBy[0]===e.actorId)
  return who(e.actorId)+": прибытие в «"+getCityLocation(e.locationId).name+"».";
 if(e.type==="public_co_presence"&&ordinary.has(e.locationId)&&Array.isArray(e.participantIds)&&e.participantIds.length>=2&&e.participantIds.length<=4&&new Set(e.participantIds).size===e.participantIds.length&&e.participantIds.every(key)&&Array.isArray(e.knownBy)&&e.knownBy.length===e.participantIds.length&&e.participantIds.every(id=>e.knownBy.includes(id)))
  return (actorId?"Ты и другие участники":"Участники: "+e.participantIds.map(who).join(", "))+": подтверждённое совместное присутствие в «"+getCityLocation(e.locationId).name+"». Эта отметка сама по себе не подтверждает разговор или завершение встречи.";
 return null;
}
export function readOwnPublicActivity({worldId,world,actorId,realMs=Date.now()}){
 if(!key(worldId)||!key(actorId)||!time(realMs))return [];
 const movement=scopedEvents(world,worldId,realMs).filter(e=>Array.isArray(e.knownBy)&&e.knownBy.includes(actorId)&&(e.actorId===actorId||e.type==="public_co_presence"&&e.participantIds?.includes(actorId)))
 .sort((a,b)=>date(b.recordedAt)-date(a.recordedAt)||b.cityMs-a.cityMs).map(e=>{const text=eventText(e,null,actorId);return text?{id:e.id,cityMs:e.cityMs,text}:null;}).filter(Boolean);
 const scope={world,worldId,actorId,realMs};
 const celebration=[...readOwnHolidayEncore(scope),...readOwnNewYearArrivalMemory(scope),...readOwnNewYearToast(scope)];
 return [...celebration,...movement.slice(0,8-celebration.length)].sort((a,b)=>a.cityMs-b.cityMs);
}
// A short, separate label in Events is a plan, never an arrival. Date shown
// is the scheduled city time; no private room or conversation is exposed.
export function projectUpcomingCityAppointments({worldId,world,roster,realMs=Date.now()}){
 if(!key(worldId)||!time(realMs)||!Array.isArray(roster))return [];
 const now=cityTimeAt(readCityClock(world?.city_clock),realMs),cityMs=now.getTime();
 const names=namesOf(roster),alreadySeen=new Set(scopedEvents(world,worldId,realMs).filter(e=>e.type==="public_co_presence").map(e=>e.id));
 const named=ids=>ids.some(id=>!names.has(id))?null:ids.map(id=>names.get(id));
 const future=[];
 for(const p of readPublicGroupPlans(world?.public_group_plans,roster,now)){
   const id=groupPlanId(p);
   if(!isAgreedPublicPlan(world,p,cityMs)||!ordinary.has(p.location_id)||alreadySeen.has("presence-"+id))continue;
   const people=named(p.participant_ids),start=date(p.starts_at);
   if(people&&Number.isFinite(start)&&start>=cityMs)future.push({id:"plan-"+id,start,where:p.location_id,people});
 }
 for(const inv of projectCityPlayerInvitations(world,roster,cityMs)){
   if(inv.status!=="accepted"||!ordinary.has(inv.locationId)||inv.startsAt<cityMs||!names.has(inv.characterId))continue;
   future.push({id:"plan-player-"+inv.id,start:inv.startsAt,where:inv.locationId,people:["Макс",names.get(inv.characterId)]});
 }
 return future.sort((a,b)=>a.start-b.start||a.id.localeCompare(b.id)).slice(0,3).map((p,i)=>({
   id:p.id,at:realMs-i,text:"План на "+formatCityClock(new Date(p.start))+" (время города) — "+p.people.join(", ")+", «"+getCityLocation(p.where).name+"». Прибытие ещё не подтверждено."
 }));
}
export function projectUnifiedActivity({worldId,world,roster,calls=[],stories=[],realMs=Date.now()}){
 if(!key(worldId)||!time(realMs))return [];
 const names=namesOf(roster),items=projectUpcomingCityAppointments({worldId,world,roster,realMs});
 for(const e of scopedEvents(world,worldId,realMs)){
  if(e.actorId&&!names.has(e.actorId)||e.participantIds?.some(id=>!names.has(id)))continue;
  const text=eventText(e,names);
  if(text)items.push({id:e.id,at:date(e.recordedAt),cityMs:e.cityMs,text:formatCityClock(new Date(e.cityMs))+(e.replayed?" (игровое, перемотка) — ":" (игровое) — ")+text});
 }
 const cityMs=cityTimeAt(world?.city_clock,realMs).getTime();
 for(const [id,name] of names){
  const plan=readSpokenOutingPlan(world,worldId,id,cityMs);
  if(plan)items.push({id:"outing-"+plan.id,at:realMs,text:name+": план — «"+plan.location+"», не раньше "+formatCityClock(new Date(plan.opensAt))+" (игровое). Прибытие ещё не подтверждено."});
 }
 const storyIds=new Set((Array.isArray(stories)?stories:[]).filter(s=>s.world_id===worldId&&key(s.id)).map(s=>s.id)),seen=new Set();
 for(const c of (Array.isArray(calls)?calls.slice(0,30):[])){
  if(!key(c?.id)||seen.has(c.id)||!storyIds.has(c.story_id)||!Object.hasOwn(statuses,c.status)||!["incoming","outgoing"].includes(c.call_type))continue;
  const actorId=c.call_type==="incoming"?c.caller_id:c.receiver_id;
  if(!names.has(actorId))continue;
  const at=date(c.ended_at||c.started_at);
  if(!Number.isFinite(at)||at>realMs)continue;
  seen.add(c.id);items.push({id:"call-"+c.id,at,text:formatCityClock(new Date(at))+" (серверное) — звонок: "+names.get(actorId)+"; "+statuses[c.status]+"."});
 }
 return items.sort((a,b)=>b.at-a.at||(b.cityMs??0)-(a.cityMs??0)||a.id.localeCompare(b.id)).slice(0,15)
  .map(({cityMs,...item})=>item);
}

function findPresence(events,planId,locationId,people,start,end,cityMs){
 const ids=JSON.stringify([...people].sort());
 return events.find(e=>e.id==="presence-"+planId&&e.type==="public_co_presence"&&e.locationId===locationId&&
  e.cityMs>=start&&e.cityMs<end&&e.cityMs<=cityMs&&
  Array.isArray(e.participantIds)&&JSON.stringify([...e.participantIds].sort())===ids&&
  Array.isArray(e.knownBy)&&JSON.stringify([...e.knownBy].sort())===ids);
}

export function presenceHistoryExpired({world,worldId,realMs},row){
 const stream=world.living_world_presence;
 return stream==null||stream.version===1&&Array.isArray(stream.events)&&stream.events.length===MAX_PRESENCE&&
  stream.events.every(e=>inScope(e,worldId)&&date(e.recordedAt)<=realMs&&date(e.recordedAt)>row.recordedAt&&e.id!=="presence-"+row.planId);
}

// The stored outcome outlives the invitation and calendar. It can
// recover a timestamp for its two participants, never a new activity.
export function archivedAppointmentTime({world,worldId,realMs,cityMs},row){
 if(!key(worldId)||!time(realMs)||!time(cityMs)||!ordinary.has(row.locationId))return null;
 const event=findPresence(scopedEvents(world,worldId,realMs),row.planId,row.locationId,
  [row.hostId,row.guestId],row.at-2*3600000,row.at,cityMs);
 if(!event||date(event.recordedAt)>row.recordedAt||row.observedCityAt!=null&&row.observedCityAt!==event.cityMs)return null;
 return event.cityMs;
}

// Read committed evidence for the specific agreement, not a forecast or a
// current-location claim. Only participants are entitled to the event.
export function readConfirmedPlanPresence({worldId,world,plans,realMs,cityMs,occupiedIds=[],includeRecordedAt=false}={}){
 if(!key(worldId)||!time(realMs)||!time(cityMs)||!Array.isArray(plans)||!Array.isArray(occupiedIds))return [];
 const occupied=new Set(occupiedIds.map(String));
 const events=scopedEvents(world,worldId,realMs);
 const result=[];
 for(const plan of plans.slice(0,60)){
  if(!Array.isArray(plan?.participant_ids)||plan.participant_ids.length<2||plan.participant_ids.length>4||new Set(plan.participant_ids).size!==plan.participant_ids.length||!plan.participant_ids.every(key)||plan.participant_ids.some(id=>occupied.has(id))||!ordinary.has(plan.location_id))continue;
  const start=date(plan.starts_at),end=date(plan.ends_at);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||!isAgreedPublicPlan(world,plan,cityMs))continue;
  const planId=groupPlanId(plan);
  const event=findPresence(events,planId,plan.location_id,plan.participant_ids,start,end,cityMs);
  if(event)result.push({plan_id:planId,participant_ids:[...plan.participant_ids],location_id:plan.location_id,observed_city_at:new Date(event.cityMs).toISOString(),...(includeRecordedAt?{recorded_at:event.recordedAt}:{})});
 }
 return result;
}

// Fictional City evidence only: no private rooms, plans, dialogue or inferences.
export function readSecurityObservations({world,worldId,roster,actorId,realMs,fromReal,fromCity,toCity}){
 const names=namesOf(roster);
 if(!names.has(actorId)||![realMs,fromReal,fromCity,toCity].every(time)||fromCity>toCity)return [];
 return scopedEvents(world,worldId,realMs).flatMap(e=>{
  const loc=getCityLocation(e.locationId);
  if(e.cityMs<=fromCity||e.cityMs>toCity||date(e.recordedAt)<=fromReal||!loc||loc.private||!ordinary.has(e.locationId))return [];
  if(e.type==="arrive"&&e.actorId===actorId&&eventText(e,names))
   return [{key:e.id,at:e.cityMs,text:"София прибыла: "+loc.name+"."}];
  if(e.type==="public_co_presence"&&e.participantIds?.includes(actorId)&&eventText(e,names)){
   const others=e.participantIds.filter(other=>other!==actorId);
   if(others.every(other=>names.has(other)))return [{key:e.id,at:e.cityMs,
     text:"София и "+others.map(other=>names.get(other)).join(", ")+" были одновременно в локации «"+loc.name+"». О чём говорили, неизвестно."}];
  }
  return [];
 }).sort((a,b)=>a.at-b.at||a.key.localeCompare(b.key)).slice(-7);
}
