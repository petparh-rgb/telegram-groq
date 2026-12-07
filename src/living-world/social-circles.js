// Durable ordinary social circles. Membership is an explicit agreement,
 // not inferred from proximity, a calendar entry, or a relationship score.
import {createHash} from "node:crypto";
import {groupPlanId} from "../city-group-plans.js";
import {readJointPlanHints} from "./joint-life-plans.js";
const DAY=86400000, MAX_GROUPS=20, MAX_CHANGES=32;
const activities=new Set(["coffee","walk","meal","shopping"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const sorted=xs=>[...xs].sort();
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&sorted(a).every((v,i)=>v===b[i]);
const idsOf=(xs,min=2,max=4)=>Array.isArray(xs)&&xs.length>=min&&xs.length<=max&&xs.every(key)&&new Set(xs).size===xs.length?sorted(xs):null;
const rosterOf=characters=>new Set(characters.filter(c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс").slice(0,100).map(c=>String(c.id)));
const idFor=(worldId,founders,createdAt)=>createHash("sha256").update(JSON.stringify([worldId,founders,createdAt])).digest("hex").slice(0,32);
const evidenceKey=(v,w)=>typeof v==="string"&&v.startsWith("worldlife:"+w+":")&&v.length<=300;
function readState(previous,worldId,cityMs){
 if(previous==null)return {version:1,items:[]};
 if(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>MAX_GROUPS)return null;
 const items=[],seen=new Set(),used=new Set();
 for(const p of previous.items){
  const founders=idsOf(p?.founders),members=idsOf(p?.members,1);
  if(!founders||!members||p.worldId!==worldId||!time(p.createdAt)||!time(p.updatedAt)||p.createdAt>p.updatedAt||p.updatedAt>cityMs||p.id!==idFor(worldId,founders,p.createdAt)||seen.has(p.id)||!activities.has(p.theme)||!["active","dissolved"].includes(p.status)||(p.status==="active")!==(members.length>=2)||!Array.isArray(p.changes)||p.changes.length<1||p.changes.length>MAX_CHANGES||!Array.isArray(p.sessions)||p.sessions.length>32)return null;
  let reconstructed=founders,previousAt=p.createdAt;
  for(let n=0;n<p.changes.length;n++){
   const c=p.changes[n];
   if(!c||!evidenceKey(c.evidence,worldId)||used.has(c.evidence)||!time(c.at)||c.at<previousAt||c.at>p.updatedAt)return null;
   if(n===0){if(c.kind!=="form"||c.at!==p.createdAt||!same(c.members,founders))return null;}
   else{
    if(reconstructed.length<2||!key(c.actorId))return null;
    if(c.kind==="join"&&!reconstructed.includes(c.actorId)&&reconstructed.length<4)reconstructed=sorted([...reconstructed,c.actorId]);
    else if(c.kind==="leave"&&reconstructed.includes(c.actorId))reconstructed=reconstructed.filter(id=>id!==c.actorId);
    else return null;
    if(!same(c.members,reconstructed))return null;
   }
   previousAt=c.at;used.add(c.evidence);
  }
  if(!same(reconstructed,members)||previousAt!==p.updatedAt)return null;
  const sessionIds=new Set();
  for(const s of p.sessions){
   if(!s||typeof s.id!=="string"||! /^[a-f0-9]{32}$/.test(s.id)||sessionIds.has(s.id)||!activities.has(s.activity)||!time(s.at)||s.at<p.createdAt||s.at>cityMs)return null;
   sessionIds.add(s.id);
  }
  seen.add(p.id);items.push({worldId,id:p.id,founders,members,theme:p.theme,createdAt:p.createdAt,updatedAt:p.updatedAt,status:p.status,changes:p.changes.map(c=>({...c,members:sorted(c.members)})),sessions:p.sessions.map(s=>({...s}))});
 }
 return {version:1,items};
}
export function readSocialCircleHints({previous,characters,worldId,cityMs,occupiedIds=[]}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return [];
 const state=readState(previous,worldId,cityMs),roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String));
 if(!state)return [];
 return state.items.filter(p=>p.status==="active"&&p.members.every(id=>roster.has(id)&&!blocked.has(id))).map(p=>{
  const recent=p.sessions.filter(s=>cityMs-s.at<=30*DAY),last=recent.length?Math.max(...recent.map(s=>s.at)):p.createdAt;
  const traditions=[...activities].map(activity=>({activity,confirmed_sessions:recent.filter(s=>s.activity===activity).length})).filter(s=>s.confirmed_sessions>=2);
  return {circle_id:p.id,member_ids:p.members,theme:p.theme,traditions,last_activity_at:new Date(last).toISOString(),dormant:cityMs-last>14*DAY};
 });
}
// verifiedResults: only results resolved with saved events and presence proof.
// Joint interests establish an opportunity to form a circle, not membership.
export function advanceSocialCircles({previous,jointPlans,characters,worldId,cityMs,occupiedIds=[],proposals,changes,savedRows,runKey,realStart,realEnd,verifiedResults}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const state=readState(previous,worldId,cityMs);
 if(!state)return previous;
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String));
 const free=ids=>ids.every(id=>roster.has(id)&&!blocked.has(id));
 const evidence=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")&&time(realStart)&&time(realEnd)&&realStart<=realEnd?savedRows.slice(0,24):[];
 const used=new Set(state.items.flatMap(p=>p.changes.map(c=>c.evidence)));
 function eventFor(ids,description){
  if(typeof description!=="string"||!description.trim())return null;
  const matches=evidence.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&evidenceKey(e.event_key,worldId)&&e.event_key.startsWith(runKey+":event:")&&e.description===description.trim()&&same(e.participant_ids,ids)&&same(e.known_by,ids)&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realEnd);
  return matches.length===1&&!used.has(matches[0].event_key)?matches[0].event_key:null;
 }
 // Only meetings completed by the exact pre-existing membership count.
 const results=Array.isArray(verifiedResults)?verifiedResults.slice(0,24):[];
 for(const p of state.items){
  p.sessions=p.sessions.filter(s=>cityMs-s.at<=30*DAY);
  if(p.status!=="active"||!free(p.members))continue;
  for(const r of results){
   const at=Date.parse(r?.ends_at),start=Date.parse(r?.starts_at);
   if(r?.status!=="completed"||!activities.has(r.activity)||!same(r.participant_ids,p.members)||!time(start)||!time(at)||start<p.updatedAt||start>=at||at>cityMs||cityMs-at>DAY||r.plan_id!==groupPlanId(r)||p.sessions.some(s=>s.id===r.plan_id))continue;
   p.sessions.push({id:r.plan_id,activity:r.activity,at});
  }
  p.sessions.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));p.sessions=p.sessions.slice(0,32);
 }
 const updates=Array.isArray(changes)?changes.slice(0,12):[];
 for(const p of state.items){
  if(p.status!=="active"||!free(p.members)||p.updatedAt>=cityMs||p.changes.length>=MAX_CHANGES)continue;
  const matches=updates.filter(c=>c?.circle_id===p.id);
  if(matches.length!==1)continue;
  const c=matches[0],actor=c.actor_id;
  if(!roster.has(actor)||blocked.has(actor))continue;
  let next,participants;
  if(c.kind==="join"&&p.members.length<4&&!p.members.includes(actor)){
   next=sorted([...p.members,actor]);participants=next;
   if(!same(c.accepted_ids,next))continue;
  }else if(c.kind==="leave"&&p.members.includes(actor)){
   next=p.members.filter(id=>id!==actor);participants=p.members;
  }else continue;
  if(next.length>=2&&state.items.some(q=>q.id!==p.id&&q.status==="active"&&same(q.members,next)))continue;
  const k=eventFor(participants,c.event_description);
  if(!k)continue;
  p.members=next;p.updatedAt=cityMs;p.status=next.length>=2?"active":"dissolved";
  p.changes.push({kind:c.kind,actorId:actor,at:cityMs,evidence:k,members:[...next]});
  // A changed circle keeps its ID/history, but old sessions are not evidence
  // of a tradition for the newly constituted membership.
  p.sessions=[];used.add(k);
 }
 const interests=readJointPlanHints({previous:jointPlans,characters,worldId,cityMs,occupiedIds}).interests;
 let added=0;
 for(const p of Array.isArray(proposals)?proposals.slice(0,6):[]){
  if(added>=1||state.items.length>=MAX_GROUPS)break;
  const ids=idsOf(p?.member_ids);
  if(!ids||!free(ids)||!same(p.accepted_ids,ids)||!activities.has(p.theme)||!interests.some(i=>i.activity===p.theme&&same(i.participant_ids,ids)&&i.confirmed_sessions>=2)||state.items.some(q=>q.status==="active"&&same(q.members,ids)))continue;
  const k=eventFor(ids,p.event_description);
  if(!k)continue;
  const id=idFor(worldId,ids,cityMs);
  if(state.items.some(q=>q.id===id))continue;
  state.items.push({worldId,id,founders:ids,members:ids,theme:p.theme,createdAt:cityMs,updatedAt:cityMs,status:"active",changes:[{kind:"form",at:cityMs,evidence:k,members:ids}],sessions:[]});used.add(k);added++;
 }
 return state;
}
