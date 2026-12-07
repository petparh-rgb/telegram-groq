// Joint ordinary goals. A proposal is not an appointment; existing invitation
// and public-meeting machinery owns scheduling, presence and completion.
import {createHash} from "node:crypto";
import {groupPlanId} from "../city-group-plans.js";
const DAY=86400000;
const kinds=new Set(["coffee","walk","meal","shopping"]);
const validKey=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const idsOf=(xs,roster)=>Array.isArray(xs)&&xs.length>=2&&xs.length<=4&&xs.every(x=>typeof x==="string"&&roster.has(x))&&new Set(xs).size===xs.length?[...xs].sort():null;
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&[...a].sort().every((v,i)=>v===b[i]);
const rosterOf=characters=>new Set(characters.filter(c=>validKey(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс").slice(0,100).map(c=>String(c.id)));
const idFor=(worldId,ids,kind,createdAt)=>createHash("sha256").update(JSON.stringify([worldId,ids,kind,createdAt])).digest("hex").slice(0,32);
const interestKey=(ids,kind)=>JSON.stringify([ids,kind]);
const places={coffee:["cafe","mall"],walk:["park","waterfront"],meal:["cafe","restaurant"],shopping:["mall"]};
function readState(previous,roster,worldId,cityMs){
 if(previous==null)return {version:1,items:[],interests:[]};
 if(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>24||!Array.isArray(previous.interests)||previous.interests.length>48)return null;
 const items=[],interests=[],seen=new Set(),used=new Set();
 for(const p of previous.items){
  const ids=idsOf(p?.participantIds,roster);
  if(!ids||!same(p.participantIds,ids)||p.worldId!==worldId||!kinds.has(p.kind)||!time(p.createdAt)||!time(p.dueAt)||!time(p.nextAt)||p.createdAt>cityMs||!Number.isInteger(p.cadenceDays)||p.cadenceDays<2||p.cadenceDays>7||p.dueAt-p.createdAt<7*DAY||p.dueAt-p.createdAt>30*DAY||p.nextAt<p.createdAt+p.cadenceDays*DAY||p.nextAt>p.dueAt+7*DAY||p.id!==idFor(worldId,ids,p.kind,p.createdAt)||seen.has(p.id)||typeof p.agreementKey!=="string"||!p.agreementKey.startsWith("worldlife:"+worldId+":")||p.agreementKey.length>300||used.has(p.agreementKey)||!Array.isArray(p.meetingIds)||p.meetingIds.length>15||new Set(p.meetingIds).size!==p.meetingIds.length||p.meetingIds.some(k=>typeof k!=="string"||! /^[a-f0-9]{32}$/.test(k))||!["active","cancelled"].includes(p.status))return null;
  seen.add(p.id);used.add(p.agreementKey);items.push({...p,participantIds:ids,meetingIds:[...p.meetingIds]});
 }
 seen.clear();
 for(const p of previous.interests){
  const ids=idsOf(p?.participantIds,roster);
  if(!ids||!kinds.has(p.kind)||!Array.isArray(p.meetings)||p.meetings.length>16||seen.has(interestKey(ids,p.kind)))return null;
  const keys=new Set();
  for(const m of p.meetings){if(typeof m?.id!=="string"||! /^[a-f0-9]{32}$/.test(m.id)||keys.has(m.id)||!time(m.at)||m.at>cityMs)return null;keys.add(m.id);}
  seen.add(interestKey(ids,p.kind));interests.push({participantIds:ids,kind:p.kind,meetings:p.meetings.map(m=>({...m}))});
 }
 return {version:1,items,interests};
}
export function readJointPlanHints({previous,characters,worldId,cityMs,occupiedIds=[]}={}){
 if(!validKey(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return {plans:[],interests:[]};
 const state=readState(previous,rosterOf(characters),worldId,cityMs),blocked=new Set(occupiedIds.map(String));
 if(!state)return {plans:[],interests:[]};
 const free=ids=>!ids.some(id=>blocked.has(id));
 return {plans:state.items.filter(p=>p.status==="active"&&cityMs<p.dueAt&&free(p.participantIds)).map(p=>({plan_id:p.id,participant_ids:p.participantIds,activity:p.kind,cadence_days:p.cadenceDays,next_at:new Date(p.nextAt).toISOString(),due_at:new Date(p.dueAt).toISOString(),completed_sessions:p.meetingIds.length})),
 interests:state.interests.filter(p=>free(p.participantIds)&&p.meetings.filter(m=>cityMs-m.at<=30*DAY).length>=2).map(p=>({participant_ids:p.participantIds,activity:p.kind,confirmed_sessions:p.meetings.filter(m=>cityMs-m.at<=30*DAY).length}))};
}
// verifiedResults must originate from the existing resolver, using saved
// event rows and confirmed presence, never proposed events or route arrivals.
export function advanceJointPlans({previous,characters,worldId,cityMs,occupiedIds=[],proposals,cancellations,savedRows,runKey,realStart,realEnd,verifiedResults}={}){
 if(!validKey(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const roster=rosterOf(characters),state=readState(previous,roster,worldId,cityMs);
 if(!state)return previous;
 const blocked=new Set(occupiedIds.map(String)),free=ids=>!ids.some(id=>blocked.has(id));
 const evidence=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")&&time(realStart)&&time(realEnd)&&realStart<=realEnd?savedRows.slice(0,24):[];
 const matchingEvent=(ids,description)=>{if(typeof description!=="string"||!description.trim())return null;
 const matches=evidence.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&typeof e.event_key==="string"&&e.event_key.startsWith(runKey+":event:")&&e.event_key.length<=300&&e.description===description.trim()&&same(e.participant_ids,ids)&&same(e.known_by,ids)&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realEnd);
 return matches.length===1?matches[0].event_key:null;};
 state.items=state.items.filter(p=>cityMs-p.dueAt<=7*DAY);
 const used=new Set(state.items.map(p=>p.agreementKey));
 // Withdrawal is unilateral, but requires a saved event involving the group
 // so that no absent character is silently assigned a new agreement.
 for(const p of state.items){
  if(p.status!=="active"||!free(p.participantIds)||cityMs>=p.dueAt)continue;
  const matches=(Array.isArray(cancellations)?cancellations.slice(0,12):[]).filter(x=>x?.plan_id===p.id);
  if(matches.length!==1||!p.participantIds.includes(matches[0].actor_id))continue;
  const k=matchingEvent(p.participantIds,matches[0].event_description);
  if(k&&!used.has(k)){p.status="cancelled";used.add(k);}
 }
 let added=0;
 const candidates=Array.isArray(proposals)?proposals.slice(0,8):[];
 for(const p of candidates){
  if(added>=2||state.items.length>=24)break;
  const ids=idsOf(p?.participant_ids,roster);
  if(!ids||!free(ids)||!same(p.accepted_ids,ids)||!kinds.has(p.activity)||!Number.isInteger(p.cadence_days)||p.cadence_days<2||p.cadence_days>7||!Number.isInteger(p.duration_days)||p.duration_days<7||p.duration_days>30||p.duration_days<p.cadence_days||!time(cityMs+p.duration_days*DAY)||state.items.some(old=>old.kind===p.activity&&same(old.participantIds,ids)&&cityMs<=old.dueAt+7*DAY))continue;
  const k=matchingEvent(ids,p.event_description);
  if(!k||used.has(k))continue;
  state.items.push({worldId,id:idFor(worldId,ids,p.activity,cityMs),participantIds:ids,kind:p.activity,cadenceDays:p.cadence_days,createdAt:cityMs,dueAt:cityMs+p.duration_days*DAY,nextAt:cityMs+p.cadence_days*DAY,agreementKey:k,meetingIds:[],status:"active"});
  used.add(k);added++;
 }
 for(const i of state.interests)i.meetings=i.meetings.filter(m=>cityMs-m.at<=30*DAY);
 state.interests=state.interests.filter(i=>i.meetings.length);
 const interests=new Map(state.interests.map(i=>[interestKey(i.participantIds,i.kind),i]));
 const results=(Array.isArray(verifiedResults)?verifiedResults.slice(0,24):[]).filter(r=>r?.status==="completed").sort((a,b)=>Date.parse(a.ends_at)-Date.parse(b.ends_at));
 for(const r of results){
  const ids=idsOf(r.participant_ids,roster),at=Date.parse(r.ends_at),start=Date.parse(r.starts_at);
  if(!ids||!free(ids)||!kinds.has(r.activity)||!places[r.activity].includes(r.location_id)||!time(at)||!time(start)||start>=at||at-start<30*60000||at-start>2*3600000||at>cityMs||cityMs-at>DAY||r.plan_id!==groupPlanId(r))continue;
  const ik=interestKey(ids,r.activity);
  let i=interests.get(ik);
  if(!i&&interests.size<48){i={participantIds:ids,kind:r.activity,meetings:[]};interests.set(ik,i);}
  if(i&&!i.meetings.some(m=>m.id===r.plan_id)){i.meetings.push({id:r.plan_id,at});i.meetings=i.meetings.sort((a,b)=>b.at-a.at).slice(0,16);}
  const p=state.items.find(p=>p.status==="active"&&p.kind===r.activity&&same(p.participantIds,ids)&&start>=p.createdAt&&at<=p.dueAt&&at>=p.nextAt-DAY&&!p.meetingIds.includes(r.plan_id)&&p.meetingIds.length<15);
  if(p){p.meetingIds.push(r.plan_id);p.nextAt=Math.max(p.nextAt,at)+p.cadenceDays*DAY;}
 }
 state.interests=[...interests.values()];
 return state;
}
