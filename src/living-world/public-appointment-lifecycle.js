import {appendResidentInvitationMessages} from "./resident-invitation-messages.js";
// Canonical public appointments are keyed by world, meeting and participant IDs.
// Timing, choices and observed attendance are intentionally independent of prose generation.
import {formatCityClock,getCityLocation} from "../city-navigation.js";
import {playerMeetingReservations} from "../city-player-invitations.js";
import {groupPlanId,normalizePublicGroupPlan,readPublicGroupPlans,publicPlansOverlap,mergePublicPlanResults,projectPublicPlanResults,matchesPublicAppointment} from "../city-group-plans.js";
import {advancePublicInvitations,isAgreedPublicPlan,readRecentlyAcceptedPublicPlans} from "./public-invitations-bridge.js";
import {readConfirmedPlanPresence,archivedAppointmentTime,presenceHistoryExpired} from "./live-activity.js";
import {completedCityInterview} from "./city-interviews.js";
import {readCityClock,cityClockPending} from "../city-clock.js";
import {readSofiaFeedOutings} from "./sofia-feed-outings.js";

const M=60_000,H=60*M,D=24*H,MAX=64;
const stamp=v=>Number.isSafeInteger(v)&&v>=0;
const date=v=>typeof v==="string"?Date.parse(v):NaN;
const rowsOf=w=>Array.isArray(w?.living_world_public_invitations?.items)&&w.living_world_public_invitations.items.length<=48
 ?w.living_world_public_invitations.items:[];
const samePair=(a,b)=>a.hostId!==a.guestId&&[a.hostId,a.guestId].includes(b.hostId)&&[a.hostId,a.guestId].includes(b.guestId)&&b.hostId!==b.guestId;
const avoid=/устал|измотан|нездоров|приболел|не хочет общаться|хочет побыть одн/iu;
const token=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,80}$/u.test(v)&&!["__proto__","prototype","constructor","__player__","max"].includes(v);

function validPlan(row,characters,cityMs){
 const created=date(row?.createdAt),where=getCityLocation(row?.plan?.location_id);
 if(!where||where.private||!token(row.hostId)||!token(row.guestId)||row.hostId===row.guestId||
    !Number.isFinite(created)||created>cityMs)return null;
 const plan=normalizePublicGroupPlan(row.plan,characters,new Date(created),{checkSchedule:false});
 return plan&&plan.participant_ids.length===2&&plan.participant_ids.includes(row.hostId)&&plan.participant_ids.includes(row.guestId)&&groupPlanId(plan)===row.id?plan:null;
}

export function publicAppointmentDecision(world,row,cityMs){
 const start=date(row?.plan?.starts_at),created=date(row?.createdAt);
 if(row?.status!=="pending"||!Number.isFinite(created)||!Number.isFinite(start)||created+30*M>cityMs||cityMs>=start)return null;
 const guest=world.per_character?.[row.guestId],host=world.per_character?.[row.hostId];
 const busy=Array.isArray(row.plan?.participant_ids)&&playerMeetingReservations(world,cityMs).some(slot=>publicPlansOverlap(slot,row.plan));
 return {invitation_id:row.id,actor_id:row.guestId,
  decision:busy||guest?.living_world_vacation_id||host?.living_world_vacation_id||avoid.test(String(guest?.current_mood||""))?"decline":"accept"};
}

function readOutcomes(world,worldId,cityMs){
 const raw=world?.living_world_public_appointment_outcomes;
 if(raw==null)return [];
 if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX)return null;
 const seen=new Set(),out=[];
 for(const a of raw.items){
  if(!a||!/^[a-f0-9]{32}$/u.test(a.planId||"")||seen.has(a.planId)||!["met","unconfirmed"].includes(a.status)||
   !stamp(a.at)||a.at>cityMs||!stamp(a.recordedAt)||!token(a.hostId)||!token(a.guestId)||a.hostId===a.guestId||
   !getCityLocation(a.locationId)||getCityLocation(a.locationId).private)return null;
  seen.add(a.planId);
  if(cityMs-a.at<=14*D)out.push(a);
 }
 return out;
}

// Calendar can show confirmed co-presence without claiming dialogue.
export function readPublicAppointmentPresence({world,worldId,realMs,cityMs}={}){
 if(!token(worldId)||!stamp(realMs)||!stamp(cityMs))return [];
 return (readOutcomes(world,worldId,cityMs)||[]).filter(row=>row.status==="met"&&row.recordedAt<=realMs);
}

export function publicAppointmentWorkDue(world,worldId,cityMs){
 const prior=readOutcomes(world,worldId,cityMs);
 if(!prior)return false;
 const seen=new Set(prior.map(x=>x.planId));
 return rowsOf(world).some(r=>r?.status==="pending"&&(publicAppointmentDecision(world,r,cityMs)||date(r.plan?.starts_at)<=cityMs)||
  r?.status==="accepted"&&!seen.has(r.id)&&date(r.plan?.ends_at)<=cityMs&&cityMs-date(r.plan.ends_at)<=7*D&&
    isAgreedPublicPlan(world,r.plan,cityMs));
}

export function publicAppointmentTravelDue(world,characters,cityMs){
 return readPublicGroupPlans(world?.public_group_plans,characters,new Date(cityMs)).some(p=>date(p.starts_at)-30*M<=cityMs&&cityMs<date(p.ends_at)&&isAgreedPublicPlan(world,p,cityMs));
}

export function advancePublicAppointmentLifecycle({world,worldId,characters,realMs,cityMs,allowReoffer=true}={}){
 if(!worldId||!world||!Array.isArray(characters)||!stamp(cityMs)||!stamp(realMs)||cityClockPending(world)||
   readCityClock(world.city_clock)?.paused||world.pending_incoming_call)return world;
 const stored=readOutcomes(world,worldId,cityMs);
 if(!stored)return world;
 const found=new Set(stored.map(x=>x.planId)),fresh=[],responses=[],elapsed=[];
 const rows=rowsOf(world);
 let expiredPending=false;
 for(const row of rows){
  const plan=validPlan(row,characters,cityMs);
  if(!plan)continue;
  const start=date(plan.starts_at),end=date(plan.ends_at);
  if(row.status==="pending"){
   if(start<=cityMs)expiredPending=true;
   else{
    const response=publicAppointmentDecision(world,row,cityMs);
    if(response)responses.push(response);
   }
  }
  if(["pending","expired"].includes(row.status)&&plan.activity!=="interview"&&start<=cityMs&&cityMs-start<=36*H)elapsed.push({row,plan,start});
  if(row.status!=="accepted"||!isAgreedPublicPlan(world,plan,cityMs)||end>cityMs||cityMs-end>7*D||found.has(row.id))continue;
  const confirmed=readConfirmedPlanPresence({worldId,world,plans:[plan],realMs,cityMs})[0];
  fresh.push({planId:row.id,hostId:row.hostId,guestId:row.guestId,locationId:plan.location_id,
    ...(confirmed?{observedCityAt:date(confirmed.observed_city_at)}:{}),
    status:confirmed?"met":"unconfirmed",at:end,recordedAt:realMs});
  found.add(row.id);
 }
 let out=fresh.length?{...world,living_world_public_appointment_outcomes:{version:1,worldId,items:[...stored,...fresh].sort((a,b)=>a.at-b.at).slice(-MAX)}}:world;
 const away=Object.entries(world.per_character||{}).filter(([,p])=>p?.living_world_vacation_id).map(([id])=>id);
 let retry=null;
 if(allowReoffer)retry=elapsed.sort((a,b)=>b.start-a.start).find(({row,start})=>
  !away.some(id=>id===row.hostId||id===row.guestId)&&!rows.some(other=>other?.id!==row.id&&samePair(row,other)&&
    (date(other.createdAt)>=date(row.createdAt)||["pending","expired"].includes(other.status)&&date(other.plan?.starts_at)>=start-3*D)));
 if(!responses.length&&!expiredPending&&!retry)return out;
 const step=(proposals=[])=>advancePublicInvitations({world,
  proposals,responses,characters,now:new Date(cityMs),occupiedIds:[]});
 let result=step(),replacement=null;
 if(retry&&result.valid){
  const start=Math.ceil((cityMs+3*H)/(30*M))*30*M,duration=date(retry.plan.ends_at)-date(retry.plan.starts_at);
  for(let at=start;at+duration<=cityMs+D;at+=30*M){
   const h=new Date(at).getUTCHours();
   if(h<9||h>=21)continue;
   const candidate={host_id:retry.row.hostId,guest_id:retry.row.guestId,location_id:retry.plan.location_id,
    activity:retry.plan.activity,starts_at:new Date(at).toISOString(),ends_at:new Date(at+duration).toISOString()};
   const next=step([candidate]);
   replacement=next.valid&&next.ledger.items.find(r=>r.status==="pending"&&r.hostId===candidate.host_id&&r.guestId===candidate.guest_id&&
    r.plan.starts_at===candidate.starts_at&&!rows.some(old=>old.id===r.id));
   if(replacement){result=next;break;}
  }
 }
 if(!result.valid)return out;
 const statusOrNew=result.ledger.items.some(r=>!rows.some(old=>old.id===r.id&&old.status===r.status));
 if(!statusOrNew)return out;
 out={...out,living_world_public_invitations:result.ledger,public_group_plans:result.plans};
 const source=replacement&&readSofiaFeedOutings(world,worldId);
 if(Array.isArray(source)&&source.some(a=>a.planId===retry.row.id))out.city_sofia_feed_outings={...world.city_sofia_feed_outings,
  items:source.map(a=>a.planId===retry.row.id?{...a,planId:replacement.id}:a)};
 return appendResidentInvitationMessages({world:out,worldId,roster:characters,cityMs,
   before:world.living_world_public_invitations,after:result.ledger});
}

// The journal's "met" records co-presence, not a completed activity. Use
// the same scoped observation for new checkpoints and legacy calendars.
// Never infer a conversation or an actual visit from a status flag alone.
export function publicAppointmentResults({world,worldId,characters,realMs,cityMs,results=[],includePending=false}){
 const now=new Date(cityMs);
 const history=mergePublicPlanResults(world.public_group_plan_results,results,characters,now);
 const observations=plans=>readConfirmedPlanPresence({world,worldId,plans,cityMs,realMs,includeRecordedAt:true});
 const seen=new Map(observations(history).map(e=>[e.plan_id,e]));
 function reconcile(row,proof){
  if(row.status==="cancelled"||row.activity!=="interview"&&row.status==="completed")return row;
  const {observed_city_at,...plan}=row;
  if(!proof)return {...plan,status:"unconfirmed"};
  if(row.activity==="interview"&&completedCityInterview({world,worldId,plan,proof,cityMs,realMs}))
   return {...plan,status:"completed"};
  return {...plan,status:"presence_confirmed",observed_city_at:proof.observed_city_at};
 }
 const resolved=history.map(row=>reconcile(row,seen.get(row.plan_id)));
 if(!includePending)return resolved;
 // Read only. An ended invitation can be waiting for the narrative worker
 // during provider backoff. Do not consume its opportunity for a dialogue.
 const existing=new Set(history.map(p=>p.plan_id));
 const pending=readRecentlyAcceptedPublicPlans(world.living_world_public_invitations,characters,now,cityMs-7*D)
  .filter(p=>!existing.has(groupPlanId(p)));
 const byId=new Map(pending.map(p=>[groupPlanId(p),p]));
 const interim=observations(pending).map(e=>{
  const plan=byId.get(e.plan_id);
  return reconcile({...plan,plan_id:e.plan_id,resolved_at:plan.ends_at},e);
 });
 return mergePublicPlanResults(resolved,interim,characters,now);
}

// A legacy summary is a fallback only for missing or rotated history.
// A rejected invitation or invalid surviving observation takes precedence.
function canUseSummary(context,row,plan){
 const {world,cityMs}=context;
 if(row.status!=="met")return false;
 if(plan){
  if(plan.status==="cancelled"||!matchesPublicAppointment(plan,row)||!isAgreedPublicPlan(world,plan,cityMs))return false;
 }else if(rowsOf(world).some(r=>r?.id===row.planId))return false;
 const at=row.observedCityAt;
 if(at!=null&&(!stamp(at)||at<(plan?date(plan.starts_at):row.at-2*H)||at>=row.at))return false;
 return presenceHistoryExpired(context,row);
}

export function projectPublicAppointmentCalendar({world,worldId,characters,realMs,cityMs,storyState={}}){
 const context={world,worldId,characters,realMs,cityMs};
 const history=publicAppointmentResults({...context,includePending:true});
 const legacy=readPublicAppointmentPresence(context).filter(row=>{
  const plan=history.find(p=>p.plan_id===row.planId&&p.status==="unconfirmed");
  return plan&&canUseSummary(context,row,plan);
 });
 return projectPublicPlanResults(history,characters,new Date(cityMs),storyState,legacy,{history:true});
}

export function publicAppointmentObservationTimes(context,outcomes,{includeArchive=false}={}){
 const {world,characters,cityMs}=context;
 const roster=Array.isArray(characters)?characters:[];
 const history=mergePublicPlanResults(world.public_group_plan_results,[],roster,new Date(cityMs));
 const plans=[],observed=new Map();
 for(const a of outcomes){
  if(a.status!=="met")continue;
  if(!roster.length&&Array.isArray(world.public_group_plan_results)&&world.public_group_plan_results.slice(0,40)
    .some(r=>r?.plan_id===a.planId&&r.status==="cancelled"))continue;
  const invitation=rowsOf(world).find(r=>r?.id===a.planId);
  // Memory is also requested by ID before display names are loaded. The
  // accepted invitation still has to match the hash, pair, room and time.
  let plan=history.find(p=>p.plan_id===a.planId);
  if(!plan&&invitation){
   plan=roster.length?validPlan(invitation,roster,cityMs):
    isAgreedPublicPlan(world,invitation.plan,cityMs)?invitation.plan:null;
  }
  if(plan?.status==="cancelled"||invitation&&(invitation.hostId!==a.hostId||invitation.guestId!==a.guestId))continue;
  if(plan&&matchesPublicAppointment(plan,a))plans.push(plan);
  if(includeArchive&&canUseSummary(context,a,plan))observed.set(a.planId,a.observedCityAt??null);
  else if(includeArchive&&!plan&&!invitation&&cityMs-a.at>7*D){
   const at=archivedAppointmentTime(context,a);
   if(at!=null)observed.set(a.planId,at);
  }
 }
 // Older outcomes have only the planned end. Never present it as arrival.
 for(const proof of readConfirmedPlanPresence({...context,plans}))observed.set(proof.plan_id,date(proof.observed_city_at));
 return observed;
}

export function formatPublicAppointmentMemory({world,worldId,actorId,characters=[],realMs,cityMs}={}){
 const own=(readOutcomes(world,worldId,cityMs)||[]).filter(a=>a.recordedAt<=realMs&&[a.hostId,a.guestId].includes(actorId)).slice(-3);
 if(!own.length)return "";
 const observed=publicAppointmentObservationTimes({world,worldId,characters,realMs,cityMs},own,{includeArchive:true});
 const verified=own.filter(a=>a.status!=="met"||observed.has(a.planId));
 if(!verified.length)return "";
 return "ИСХОДЫ ТВОИХ ПУБЛИЧНЫХ ВСТРЕЧ (только факты):\n"+verified.map(a=>{
  const peerId=a.hostId===actorId?a.guestId:a.hostId,place=getCityLocation(a.locationId).name;
  const peer=(Array.isArray(characters)?characters:[]).find(c=>String(c?.id)===peerId)?.name;
  const who=String(peer||"Собеседник").replace(/[\r\n]+/gu," ").slice(0,55);
  const at=observed.get(a.planId);
  const when=stamp(at)&&at>=a.at-2*H&&at<a.at?" ("+formatCityClock(new Date(at))+", время города)":"";
  return a.status==="met"?who+": совместное присутствие в «"+place+"» подтверждено"+when+". О разговоре суди только по отдельной записи."
    :who+": время встречи в «"+place+"» прошло, совместное присутствие не подтверждено; причина неизвестна.";
 }).join("\n");
}
