// Persistent causal threads of ordinary life. A scheduled follow-up is not
// evidence of an event. Every transition references a distinct saved event.
import {createHash} from "node:crypto";
const H=3600000,DAY=24*H,MAX=32,MAX_STEPS=6;
const kinds=new Set(["errand","project","misunderstanding","social_plan","unexpected_change","personal_goal"]);
const transitions=new Set(["develop","setback","resolve","abandon"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const rosterOf=characters=>new Set(characters.filter(c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс").slice(0,100).map(c=>String(c.id)));
const idsOf=xs=>Array.isArray(xs)&&xs.length>=1&&xs.length<=4&&xs.every(key)&&new Set(xs).size===xs.length?[...xs].sort():null;
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&[...a].sort().every((v,i)=>v===b[i]);
const evKey=(v,w)=>typeof v==="string"&&v.startsWith("worldlife:"+w+":")&&v.length<=300;
const idFor=(w,k)=>createHash("sha256").update(JSON.stringify([w,k])).digest("hex").slice(0,32);
const cleanText=v=>typeof v==="string"&&v.trim().length>0&&v.length<=700;
function read(previous,w,cityMs,realMs){
 if(previous==null)return [];
 if(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>MAX)return null;
 const used=new Set(),seen=new Set(),out=[];
 for(const p of previous.items){
  const ids=idsOf(p?.participantIds);
  if(!ids||p.worldId!==w||!kinds.has(p.kind)||!time(p.createdCityAt)||p.createdCityAt>cityMs||!time(p.dueAt)||p.dueAt-p.createdCityAt<DAY||p.dueAt-p.createdCityAt>14*DAY||!time(p.nextAt)||p.nextAt<p.createdCityAt||p.nextAt>p.dueAt||!["open","resolved","abandoned","expired"].includes(p.status)||!Array.isArray(p.steps)||p.steps.length<1||p.steps.length>MAX_STEPS||p.id!==idFor(w,p.steps[0]?.eventKey)||seen.has(p.id))return null;
  let lastReal=-1,lastCity=p.createdCityAt;
  for(let i=0;i<p.steps.length;i++){
   const s=p.steps[i];
   if(!s||!evKey(s.eventKey,w)||used.has(s.eventKey)||!cleanText(s.description)||!time(s.realAt)||s.realAt>realMs||s.realAt<=lastReal||!time(s.cityAt)||s.cityAt>cityMs||s.cityAt<lastCity||s.cityAt>p.dueAt||(i===0?s.kind!=="start"||s.cityAt!==p.createdCityAt:!transitions.has(s.kind)||s.parentEventKey!==p.steps[i-1].eventKey))return null;
   if(i<p.steps.length-1&&["resolve","abandon"].includes(s.kind))return null;
   used.add(s.eventKey);lastReal=s.realAt;lastCity=s.cityAt;
  }
  const last=p.steps.at(-1);
  if((p.status==="resolved")!==(last.kind==="resolve")||(p.status==="abandoned")!==(last.kind==="abandon")||(p.status==="expired"&&cityMs<p.dueAt)||(p.status==="open"&&p.steps.length>=MAX_STEPS)||p.nextAt<last.cityAt)return null;
  seen.add(p.id);out.push({worldId:w,id:p.id,kind:p.kind,participantIds:ids,createdCityAt:p.createdCityAt,dueAt:p.dueAt,nextAt:p.nextAt,status:p.status,steps:p.steps.map(s=>({...s}))});
 }
 return out;
}
export function readCausalThreadHints({previous,characters,worldId,cityMs,realMs,occupiedIds=[]}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return [];
 const rows=read(previous,worldId,cityMs,realMs);
 if(!rows)return [];
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String));
 return rows.filter(p=>p.participantIds.every(id=>roster.has(id)&&!blocked.has(id))&&cityMs-p.dueAt<=7*DAY).sort((a,b)=>Number(b.status==="open"&&cityMs>=b.nextAt)-Number(a.status==="open"&&cityMs>=a.nextAt)||a.nextAt-b.nextAt).slice(0,12).map(p=>({
  thread_id:p.id,kind:p.kind,participant_ids:p.participantIds,status:p.status==="open"&&cityMs>=p.dueAt?"expired":p.status,
  due_at:new Date(p.dueAt).toISOString(),next_at:new Date(p.nextAt).toISOString(),eligible:p.status==="open"&&cityMs>=p.nextAt&&cityMs<p.dueAt,
  source:p.steps[0].description,last_event:p.steps.at(-1).description,parent_event_key:p.steps.at(-1).eventKey,remaining_steps:MAX_STEPS-p.steps.length
 }));
}
export function advanceCausalThreads({previous,characters,worldId,cityMs,realMs,realStart,occupiedIds=[],proposals,updates,savedRows,runKey}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!time(realStart)||realStart>realMs||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const old=read(previous,worldId,cityMs,realMs);
 if(!old)return previous;
 const rows=old.filter(p=>cityMs-p.dueAt<=7*DAY),used=new Set(rows.flatMap(p=>p.steps.map(s=>s.eventKey)));
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String)),free=ids=>ids.every(id=>roster.has(id)&&!blocked.has(id));
 const events=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")?savedRows.slice(0,24):[];
 function match(ids,description){
  if(typeof description!=="string"||!description.trim())return null;
  const found=events.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&evKey(e.event_key,worldId)&&e.event_key.startsWith(runKey+":event:")&&cleanText(e.description)&&e.description===description.trim()&&same(e.participant_ids,ids)&&same(e.known_by,ids)&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realMs);
  return found.length===1&&!used.has(found[0].event_key)?found[0]:null;
 }
 const candidates=Array.isArray(updates)?updates.slice(0,12):[];
 let advanced=0;
 for(const p of rows){
  if(p.status!=="open")continue;
  if(cityMs>=p.dueAt){p.status="expired";continue;}
  if(advanced>=2||cityMs<p.nextAt||!free(p.participantIds))continue;
  const last=p.steps.at(-1),matches=candidates.filter(x=>x?.thread_id===p.id);
  if(matches.length!==1)continue;
  const x=matches[0];
  if(x.parent_event_key!==last.eventKey||!transitions.has(x.kind)||!same(x.participant_ids,p.participantIds)||cityMs<=last.cityAt)continue;
  const terminal=["resolve","abandon"].includes(x.kind);
  if(!terminal&&(p.steps.length>=MAX_STEPS-1||!Number.isInteger(x.followup_hours)||x.followup_hours<6||x.followup_hours>72||!time(cityMs+x.followup_hours*H)||cityMs+x.followup_hours*H>=p.dueAt))continue;
  const e=match(p.participantIds,x.event_description),at=Date.parse(e?.occurred_at);
  if(!e||at<=last.realAt)continue;
  p.steps.push({kind:x.kind,eventKey:e.event_key,parentEventKey:last.eventKey,description:e.description,realAt:at,cityAt:cityMs});
  used.add(e.event_key);p.nextAt=terminal?cityMs:cityMs+x.followup_hours*H;p.status=x.kind==="resolve"?"resolved":x.kind==="abandon"?"abandoned":"open";advanced++;
 }
 let added=0;
 for(const x of Array.isArray(proposals)?proposals.slice(0,8):[]){
  if(added>=2||rows.length>=MAX)break;
  const ids=idsOf(x?.participant_ids);
  if(!ids||!free(ids)||!kinds.has(x.kind)||!Number.isInteger(x.duration_days)||x.duration_days<1||x.duration_days>14||!Number.isInteger(x.followup_hours)||x.followup_hours<6||x.followup_hours>72||x.followup_hours*H>=x.duration_days*DAY||!time(cityMs+x.duration_days*DAY)||rows.some(p=>p.status==="open"&&p.kind===x.kind&&same(p.participantIds,ids))||ids.some(id=>rows.filter(p=>p.status==="open"&&p.participantIds.includes(id)).length>=2))continue;
  const e=match(ids,x.event_description);
  if(!e)continue;
  const id=idFor(worldId,e.event_key);
  if(rows.some(p=>p.id===id))continue;
  rows.push({worldId,id,kind:x.kind,participantIds:ids,createdCityAt:cityMs,dueAt:cityMs+x.duration_days*DAY,nextAt:cityMs+x.followup_hours*H,status:"open",steps:[{kind:"start",eventKey:e.event_key,description:e.description,realAt:Date.parse(e.occurred_at),cityAt:cityMs}]});used.add(e.event_key);added++;
 }
 return {version:1,items:rows};
}
