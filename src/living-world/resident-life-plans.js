// Durable ordinary goals spanning 2–30 city days. Plans are intentions,
 // not evidence of action. Only a scoped newly inserted event can advance a step.
import {createHash} from "node:crypto";
const DAY=86400000;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const kinds={routine:["choose_routine","try_routine","review_routine"],learning:["choose_topic","practice","review_progress"],errands:["prepare","complete_errand","review_result"],leisure:["choose_activity","try_activity","review_experience"]};
const rosterOf=characters=>new Set(characters.filter(c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс").slice(0,100).map(c=>String(c.id)));
const idFor=(worldId,actorId,kind,createdAt)=>createHash("sha256").update(JSON.stringify([worldId,actorId,kind,createdAt])).digest("hex").slice(0,32);
function readPlans(previous,roster,worldId,cityMs){
 if(previous==null)return [];
 if(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>100)return null;
 const out=[],seen=new Set();
 for(const p of previous.items){
  if(p?.worldId!==worldId||!roster.has(p.actorId)||!Object.hasOwn(kinds,p.kind)||!time(p.createdAt)||!time(p.dueAt)||p.createdAt>cityMs||p.dueAt-p.createdAt<2*DAY||p.dueAt-p.createdAt>30*DAY||p.id!==idFor(worldId,p.actorId,p.kind,p.createdAt)||!Number.isInteger(p.step)||p.step<0||p.step>3||!Array.isArray(p.evidence)||p.evidence.length!==p.step||new Set(p.evidence).size!==p.step||p.evidence.some(k=>typeof k!=="string"||!k.startsWith("worldlife:"+worldId+":")||k.length>300)||!time(p.updatedAt)||p.updatedAt<p.createdAt||p.updatedAt>cityMs||seen.has(p.actorId))return null;
  seen.add(p.actorId);
  out.push({worldId,actorId:p.actorId,kind:p.kind,id:p.id,createdAt:p.createdAt,dueAt:p.dueAt,step:p.step,evidence:[...p.evidence],updatedAt:p.updatedAt});
 }
 return out;
}
export function readLifePlanHints({previous,characters,worldId,cityMs,occupiedIds=[]}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return [];
 const blocked=new Set(occupiedIds.map(String)),rows=readPlans(previous,rosterOf(characters),worldId,cityMs);
 return (rows||[]).filter(p=>!blocked.has(p.actorId)&&p.step<3&&cityMs<p.dueAt).map(p=>({actor_id:p.actorId,plan_id:p.id,kind:p.kind,next_step:kinds[p.kind][p.step],completed_steps:p.step,due_at:new Date(p.dueAt).toISOString()}));
}
export function advanceLifePlans({previous,characters,worldId,cityMs,occupiedIds=[],proposals,progress,savedRows,runKey,realStart,realEnd}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String)),rows=readPlans(previous,roster,worldId,cityMs);
 // Fail closed on rewind or malformed persisted plans, without discarding history.
 if(rows===null)return previous;
 const byActor=new Map(rows.map(p=>[p.actorId,p]));
 const updates=Array.isArray(progress)?progress.slice(0,12):[];
 const evidenceRows=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")&&time(realStart)&&time(realEnd)&&realStart<=realEnd?savedRows.slice(0,24):[];
 for(const p of rows){
  if(blocked.has(p.actorId)||p.step>=3||cityMs>=p.dueAt||p.updatedAt>=cityMs)continue;
  const matches=updates.filter(x=>x?.actor_id===p.actorId&&x.plan_id===p.id);
  if(matches.length!==1||matches[0].step!==kinds[p.kind][p.step]||typeof matches[0].event_description!=="string"||!matches[0].event_description.trim())continue;
  const e=evidenceRows.filter(r=>r?.world_id===worldId&&r.event_type==="offscreen"&&typeof r.event_key==="string"&&r.event_key.startsWith(runKey+":event:")&&r.event_key.length<=300&&!p.evidence.includes(r.event_key)&&r.description===matches[0].event_description.trim()&&Date.parse(r.occurred_at)>=realStart&&Date.parse(r.occurred_at)<=realEnd&&Array.isArray(r.participant_ids)&&r.participant_ids.length===1&&r.participant_ids[0]===p.actorId&&Array.isArray(r.known_by)&&r.known_by.length===1&&r.known_by[0]===p.actorId);
  if(e.length!==1)continue;
  p.step++;p.evidence.push(e[0].event_key);p.updatedAt=cityMs;
 }
 const candidates=Array.isArray(proposals)?proposals.slice(0,8):[];
 let added=0;
 for(const p of candidates){
  if(added>=2)break;
  if(!roster.has(p?.actor_id)||blocked.has(p.actor_id)||!Object.hasOwn(kinds,p.kind)||!Number.isInteger(p.duration_days)||p.duration_days<2||p.duration_days>30||!time(cityMs+p.duration_days*DAY)||candidates.filter(x=>x?.actor_id===p.actor_id).length!==1)continue;
  const old=byActor.get(p.actor_id);
  // Retain a completed/expired plan for 7 days before replacement.
  if(old&&cityMs<Math.max(old.updatedAt,old.step===3?old.updatedAt:old.dueAt)+7*DAY)continue;
  byActor.set(p.actor_id,{worldId,actorId:p.actor_id,kind:p.kind,id:idFor(worldId,p.actor_id,p.kind,cityMs),createdAt:cityMs,dueAt:cityMs+p.duration_days*DAY,step:0,evidence:[],updatedAt:cityMs});added++;
 }
 return {version:1,items:[...byActor.values()].sort((a,b)=>a.actorId.localeCompare(b.actorId))};
}
