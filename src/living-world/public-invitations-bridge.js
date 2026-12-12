// Bridge the tested social decision reducer into the production world's
// existing public-plan ledger. A proposal and its response must be committed
// in different simulation checkpoints; neither implies attendance.
import {playerMeetingReservations} from "../city-player-invitations.js";
import {applySocialDecision} from "./social-meetings.js";
import {groupPlanId,normalizePublicGroupPlan,mergePublicGroupPlans} from "../city-group-plans.js";
const HOUR=3600000,MAX=48,MAX_PENDING=8;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","prototype","constructor","__player__"].includes(v);
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс";
const status=new Set(["pending","accepted","declined","expired"]);
const iso=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
// Group calendars also contain standalone plans (e.g. birthdays). When an
// invitation exists for this exact plan its decision outranks a stale copy.
export function isAgreedPublicPlan(world,plan,cityMs){
 if(!Array.isArray(plan?.participant_ids)||plan.participant_ids.length<2||plan.participant_ids.length>4||
    !plan.participant_ids.every(key))return false;
 const ledger=world?.living_world_public_invitations;
 if(ledger==null)return true;
 if(ledger.version!==1||!Array.isArray(ledger.items)||ledger.items.length>MAX)return false;
 const id=groupPlanId(plan),matches=ledger.items.filter(row=>row?.id===id);
 if(!matches.length)return true;
 const [row]=matches;
 return matches.length===1&&row.status==="accepted"&&iso(row.createdAt)&&iso(row.resolvedAt)&&
  Date.parse(row.createdAt)<=Date.parse(row.resolvedAt)&&Date.parse(row.resolvedAt)<=cityMs&&
  Date.parse(row.resolvedAt)<Date.parse(plan.starts_at)&&plan.participant_ids.length===2&&
  row.hostId!==row.guestId&&plan.participant_ids.includes(row.hostId)&&plan.participant_ids.includes(row.guestId)&&
  Array.isArray(row.plan?.participant_ids)&&row.plan.participant_ids.length===2&&row.plan.participant_ids.every(key)&&groupPlanId(row.plan)===id;
}

function readLedger(ledger,characters,now){
 if(ledger==null)return [];
 if(ledger.version!==1||!Array.isArray(ledger.items)||ledger.items.length>MAX)return null;
 const roster=new Set(characters.filter(adult).map(c=>String(c.id))),seen=new Set(),rows=[];
 for(const raw of ledger.items){
  if(!raw||!key(raw.hostId)||!key(raw.guestId)||raw.hostId===raw.guestId||
   !status.has(raw.status)||!iso(raw.createdAt)||Date.parse(raw.createdAt)>now||!key(raw.id)||seen.has(raw.id))return null;
  seen.add(raw.id);
  if(!roster.has(raw.hostId)||!roster.has(raw.guestId))continue;
  const plan=normalizePublicGroupPlan(raw.plan,characters,new Date(raw.createdAt),{checkSchedule:false});
  if(!plan||plan.participant_ids.length!==2||!plan.participant_ids.includes(raw.hostId)||!plan.participant_ids.includes(raw.guestId)||groupPlanId(plan)!==raw.id)return null;
  if(raw.status==="pending"?raw.resolvedAt!==null:(!iso(raw.resolvedAt)||Date.parse(raw.resolvedAt)<Date.parse(raw.createdAt)||Date.parse(raw.resolvedAt)>now))return null;
  if(raw.status!=="pending"&&now-Date.parse(raw.resolvedAt)>7*24*HOUR)continue;
  rows.push({id:raw.id,hostId:raw.hostId,guestId:raw.guestId,status:raw.status,createdAt:raw.createdAt,resolvedAt:raw.resolvedAt,plan});
 }
 return rows;
}
export function readPublicInvitationInbox(ledger,characters,now=new Date()){
 const at=now.getTime();
 if(!Number.isFinite(at)||!Array.isArray(characters))return [];
 return (readLedger(ledger,characters,at)||[]).filter(r=>r.status==="pending"&&Date.parse(r.plan.starts_at)>at).map(r=>({id:r.id,host_id:r.hostId,guest_id:r.guestId,...r.plan}));
}
// Calendar plans expire after their end time. The validated accepted ledger
// is still the evidence source for a completed meeting awaiting narration.
export function readRecentlyAcceptedPublicPlans(ledger,characters,now,after){
 const at=now?.getTime();
 if(!Number.isFinite(at)||!Number.isFinite(after)||after>at||!Array.isArray(characters))return [];
 return (readLedger(ledger,characters,at)||[]).filter(row=>row.status==="accepted"&&
   Date.parse(row.plan.ends_at)<=at&&Date.parse(row.plan.ends_at)>after&&
   Date.parse(row.resolvedAt)<Date.parse(row.plan.starts_at))
  .map(row=>row.plan).sort((a,b)=>b.ends_at.localeCompare(a.ends_at));
}
export function advancePublicInvitations({world,ledger=world?.living_world_public_invitations,plans=world?.public_group_plans,proposals,responses,characters,now=new Date(),occupiedIds=[]}={}){
 const at=now.getTime();
 if(!Number.isFinite(at)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return {ledger,plans,valid:false};
 const reserved=playerMeetingReservations(world,at);
 const existing=mergePublicGroupPlans(plans,[],characters,now,{occupiedIds,reserved});
 const rows=readLedger(ledger,characters,at);
 if(!rows)return {ledger,plans:existing,valid:false};
 const occupied=new Set(occupiedIds.map(String));
 const people=Object.create(null),meetings=Object.create(null);
 for(const c of characters.filter(adult))people[String(c.id)]={id:String(c.id),occupied:occupied.has(String(c.id)),locationId:null};
 for(const r of rows)meetings[r.id]={id:r.id,hostId:r.hostId,guestId:r.guestId,status:r.status,locationId:r.plan.location_id,activity:r.plan.activity,startsAt:Date.parse(r.plan.starts_at),endsAt:Date.parse(r.plan.ends_at)};
 let state={people,meetings,playerId:"__player__"},acceptedPlans=existing,promoted=0;
 const timestamp=now.toISOString();
 const apply=p=>{const result=applySocialDecision(state,p,at);if(result.ok)state={...state,meetings:result.meetings};return result.ok;};
 const actions=Array.isArray(responses)?responses.slice(0,16):[];
 // Only prior committed pending rows are eligible for a response.
 for(const r of rows){
  if(r.status!=="pending")continue;
  if(Date.parse(r.plan.starts_at)<=at){
   if(apply({type:"expire_invitation",actorId:r.hostId,meetingId:r.id})){r.status="expired";r.resolvedAt=timestamp;}
   continue;
  }
  if(occupied.has(r.hostId)||occupied.has(r.guestId))continue;
  const matches=actions.filter(a=>a?.invitation_id===r.id);
  if(matches.length!==1||matches[0].actor_id!==r.guestId||!["accept","decline"].includes(matches[0].decision))continue;
  const accept=matches[0].decision==="accept";
  let nextPlans;
  if(accept){
   if(promoted>=3)continue;
   nextPlans=mergePublicGroupPlans(acceptedPlans,[r.plan],characters,now,{occupiedIds,reserved});
   if(nextPlans.length!==acceptedPlans.length+1||!nextPlans.some(p=>groupPlanId(p)===r.id))continue;
  }
  if(!apply({type:accept?"accept_invitation":"decline_invitation",actorId:r.guestId,meetingId:r.id}))continue;
  r.status=accept?"accepted":"declined";r.resolvedAt=timestamp;
  if(accept){acceptedPlans=nextPlans;promoted++;}
 }
 let added=0;
 for(const raw of Array.isArray(proposals)?proposals.slice(0,12):[]){
  if(added>=2||rows.length>=MAX||rows.filter(r=>r.status==="pending").length>=MAX_PENDING)break;
  if(!key(raw?.host_id)||!key(raw?.guest_id)||raw.host_id===raw.guest_id||occupied.has(raw.host_id)||occupied.has(raw.guest_id))continue;
  const plan=normalizePublicGroupPlan({...raw,participant_ids:[raw.host_id,raw.guest_id]},characters,now);
  // A normal background simulation runs no more frequently than every two
  // hours; leave room for a later independent decision before the meeting.
  if(!plan||Date.parse(plan.starts_at)<at+3*HOUR)continue;
  const id=groupPlanId(plan);
  if(rows.some(r=>r.id===id))continue;
  const possible=mergePublicGroupPlans(acceptedPlans,[plan],characters,now,{occupiedIds,reserved});
  if(possible.length!==acceptedPlans.length+1)continue;
  if(!apply({id,type:"invite",actorId:raw.host_id,guestId:raw.guest_id,locationId:plan.location_id,activity:plan.activity,startsAt:Date.parse(plan.starts_at),endsAt:Date.parse(plan.ends_at)}))continue;
  rows.push({id,hostId:raw.host_id,guestId:raw.guest_id,status:"pending",createdAt:timestamp,resolvedAt:null,plan});added++;
 }
 return {valid:true,ledger:{version:1,items:rows},plans:acceptedPlans};
}

// Read-only bounded operator view. An elapsed pending invitation is labeled
// expired by time, but no decision is fabricated or persisted by this read.
export function projectPublicInvitations(ledger,characters,now=new Date(),enabled=false){
 const at=now.getTime();
 if(!Number.isFinite(at)||!Array.isArray(characters))return {status:"unavailable",items:[]};
 const rows=readLedger(ledger,characters,at);
 if(rows===null)return {status:"unavailable",items:[]};
 return {status:!enabled?"disabled":ledger==null?"not_recorded":"snapshot_available",items:rows.map(r=>({id:r.id,hostId:r.hostId,guestId:r.guestId,decision:r.status,expiredByTime:r.status==="pending"&&Date.parse(r.plan.starts_at)<=at,locationId:r.plan.location_id,activity:r.plan.activity,startsAt:r.plan.starts_at,endsAt:r.plan.ends_at,createdAt:r.createdAt,resolvedAt:r.resolvedAt})).sort((a,b)=>Date.parse(b.resolvedAt||b.createdAt)-Date.parse(a.resolvedAt||a.createdAt)),retentionLimit:MAX,completeHistory:false};
}
