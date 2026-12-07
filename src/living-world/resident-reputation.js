// Directional, bounded reputation. Firsthand evidence and reported
// information are separate; neither rewrites relationship scores.
import {createHash} from "node:crypto";
const DAY=86400000,MAX=240;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&[...a].sort().every((v,i)=>v===b[i]);
const types=new Set(["helpful","unhelpful","promise","fulfilled","broken","released"]);
const observations=new Set(["helpful","unhelpful"]);
const reports=new Set(["helpful","unhelpful","fulfilled","broken"]);
const rosterOf=characters=>new Set(characters.filter(c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс").slice(0,100).map(c=>String(c.id)));
const evidence=(v,w)=>typeof v==="string"&&v.startsWith("worldlife:"+w+":")&&v.length<=300;
const promiseId=(w,a,b,e)=>createHash("sha256").update(JSON.stringify([w,a,b,e])).digest("hex").slice(0,32);
function read(previous,w,now){
 if(previous==null)return {version:1,direct:[],reported:[]};
 if(previous.version!==1||!Array.isArray(previous.direct)||!Array.isArray(previous.reported)||previous.direct.length>MAX||previous.reported.length>MAX)return null;
 const direct=[],reported=[],used=new Set();
 for(const x of previous.direct){
  if(x?.worldId!==w||!key(x.observerId)||!key(x.subjectId)||x.observerId===x.subjectId||!types.has(x.kind)||!time(x.at)||x.at>now||!evidence(x.eventKey,w)||used.has(x.eventKey))return null;
  if(x.kind==="promise"&&(!time(x.dueAt)||x.dueAt<=x.at||x.dueAt-x.at>14*DAY||x.promiseId!==promiseId(w,x.subjectId,x.observerId,x.eventKey)))return null;
  if(["fulfilled","broken","released"].includes(x.kind)&&! /^[a-f0-9]{32}$/.test(x.promiseId||""))return null;
  used.add(x.eventKey);direct.push({...x});
 }
 used.clear();const sources=new Set();
 for(const x of previous.reported){
  const k=JSON.stringify([x?.observerId,x?.sourceKey]);
  if(x?.worldId!==w||!key(x.observerId)||!key(x.subjectId)||!key(x.senderId)||new Set([x.observerId,x.subjectId,x.senderId]).size!==3||!reports.has(x.kind)||!time(x.at)||x.at>now||!evidence(x.eventKey,w)||!evidence(x.sourceKey,w)||used.has(x.eventKey)||sources.has(k))return null;
  used.add(x.eventKey);sources.add(k);reported.push({...x});
 }
 return {version:1,direct,reported};
}
const openPromises=(rows,now)=>rows.filter(p=>p.kind==="promise"&&now-p.at<=30*DAY&&!rows.some(x=>x.kind!=="promise"&&x.promiseId===p.promiseId));
export function readReputationHints({previous,characters,worldId,realMs,occupiedIds=[]}={}){
 if(!key(worldId)||!time(realMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return {};
 const state=read(previous,worldId,realMs),roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String));
 if(!state)return {};
 const allowed=id=>roster.has(id)&&!blocked.has(id);
 const out={};
 for(const observerId of roster){
  if(!allowed(observerId))continue;
  const direct=state.direct.filter(x=>x.observerId===observerId&&allowed(x.subjectId)&&realMs-x.at<=30*DAY);
  const reported=state.reported.filter(x=>x.observerId===observerId&&allowed(x.subjectId)&&realMs-x.at<=14*DAY);
  const promises=openPromises(direct,realMs).map(x=>({promise_id:x.promiseId,subject_id:x.subjectId,due_at:new Date(x.dueAt).toISOString(),overdue:realMs>x.dueAt}));
  const subjects=[...new Set([...direct,...reported].map(x=>x.subjectId))];
  const opinions=subjects.map(subject_id=>{
   const d=direct.filter(x=>x.subjectId===subject_id),r=reported.filter(x=>x.subjectId===subject_id);
   const count=k=>d.filter(x=>x.kind===k).length;
   return {subject_id,firsthand:{helpful:count("helpful"),unhelpful:count("unhelpful"),fulfilled:count("fulfilled"),broken:count("broken")},reported:r.slice(-6).map(x=>({kind:x.kind,source_character_id:x.senderId}))};
  }).slice(0,12);
  if(opinions.length||promises.length)out[observerId]={opinions,open_promises:promises.slice(0,8)};
 }
 return out;
}
export function advanceReputation({previous,characters,worldId,realMs,realStart,occupiedIds=[],proposals,savedRows,runKey,transfers,sourceRows}={}){
 if(!key(worldId)||!time(realMs)||!time(realStart)||realStart>realMs||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const state=read(previous,worldId,realMs);
 if(!state)return previous;
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String)),free=id=>roster.has(id)&&!blocked.has(id);
 state.direct=state.direct.filter(x=>realMs-x.at<=30*DAY);
 state.reported=state.reported.filter(x=>realMs-x.at<=14*DAY);
 const rows=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")?savedRows.slice(0,32):[];
 const valid=(r,prefix)=>r?.world_id===worldId&&evidence(r.event_key,worldId)&&r.event_key.startsWith(runKey+prefix)&&Date.parse(r.occurred_at)>=realStart&&Date.parse(r.occurred_at)<=realMs;
 const used=new Set(state.direct.map(x=>x.eventKey));
 // Use only promises present before this cycle; no create-and-resolve.
 const pending=openPromises(state.direct,realMs),resolved=new Set();
 const candidates=Array.isArray(proposals)?proposals.slice(0,8):[];
 let added=0;
 for(const p of candidates){
  if(added>=3||state.direct.length>=MAX)break;
  const a=p?.observer_id,b=p?.subject_id,kind=p?.kind;
  if(a===b||!free(a)||!free(b)||!types.has(kind)||typeof p.event_description!=="string"||!p.event_description.trim())continue;
  const ids=[a,b].sort();
  const matches=rows.filter(r=>valid(r,":event:")&&r.event_type==="offscreen"&&same(r.participant_ids,ids)&&same(r.known_by,ids)&&r.description===p.event_description.trim());
  if(matches.length!==1||used.has(matches[0].event_key))continue;
  const e=matches[0],at=Date.parse(e.occurred_at),x={worldId,observerId:a,subjectId:b,kind,eventKey:e.event_key,at};
  if(kind==="promise"){
   if(!Number.isInteger(p.due_days)||p.due_days<1||p.due_days>14||!time(at+p.due_days*DAY)||pending.some(q=>q.observerId===a&&q.subjectId===b)||state.direct.some(q=>q.kind==="promise"&&q.at===at&&q.observerId===a&&q.subjectId===b))continue;
   x.dueAt=at+p.due_days*DAY;x.promiseId=promiseId(worldId,b,a,e.event_key);
  }else if(!observations.has(kind)){
   const old=pending.find(q=>q.promiseId===p.promise_id&&q.observerId===a&&q.subjectId===b);
   if(!old||at<=old.at||resolved.has(old.promiseId)||(kind==="broken"&&at<old.dueAt))continue;
   x.promiseId=old.promiseId;resolved.add(old.promiseId);
  }
  state.direct.push(x);used.add(e.event_key);added++;
 }
 // Reports derive only from an already recorded firsthand observation and a
 // newly saved, normalized disclosure. No recursive rumor propagation.
 const historical=Array.isArray(sourceRows)?sourceRows:[];
 const knownBefore=Array.isArray(previous?.direct)?previous.direct:[];
 const seen=new Set(state.reported.map(x=>JSON.stringify([x.observerId,x.sourceKey])));
 for(const [index,tr] of (Array.isArray(transfers)?transfers.slice(0,4):[]).entries()){
  if(state.reported.length>=MAX)break;
  const sender=tr?.sender_character_id,recipient=tr?.recipient_character_id;
  if(sender===recipient||!free(sender)||!free(recipient))continue;
  const source=knownBefore.find(x=>x.observerId===sender&&x.eventKey===tr.source_event_key&&reports.has(x.kind)&&realMs-x.at<=30*DAY);
  if(!source||source.subjectId===recipient||!free(source.subjectId))continue;
  const s=historical.filter(e=>e?.world_id===worldId&&e.event_key===source.eventKey&&e.event_type==="offscreen"&&same(e.participant_ids,[sender,source.subjectId].sort())&&same(e.known_by,[sender,source.subjectId].sort()));
  if(s.length!==1)continue;
  const events=rows.filter(r=>valid(r,":knowledge-transfer:")&&r.event_key===runKey+":knowledge-transfer:"+index&&r.event_type==="disclosure"&&same(r.participant_ids,[sender,recipient].sort())&&same(r.known_by,[sender,recipient].sort()));
  const k=JSON.stringify([recipient,source.eventKey]);
  if(events.length!==1||seen.has(k)||state.reported.some(x=>x.eventKey===events[0].event_key))continue;
  state.reported.push({worldId,observerId:recipient,subjectId:source.subjectId,senderId:sender,kind:source.kind,sourceKey:source.eventKey,eventKey:events[0].event_key,at:Date.parse(events[0].occurred_at)});seen.add(k);
 }
 return state;
}
