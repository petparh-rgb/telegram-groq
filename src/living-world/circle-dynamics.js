// Social interaction between existing circles, not collective personality.
import {readSocialCircleHints} from "./social-circles.js";
import {groupPlanId} from "../city-group-plans.js";
const DAY=86400000, MAX=80;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const sort=xs=>[...xs].sort();
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&sort(a).every((v,i)=>v===b[i]);
const ids=xs=>Array.isArray(xs)&&xs.length>=2&&xs.length<=4&&xs.every(key)&&new Set(xs).size===xs.length?sort(xs):null;
const kinds=new Set(["meeting","cooperation","disagreement","reconciliation"]);
const activities=new Set(["coffee","walk","meal","shopping"]);
const signature=(a,b)=>JSON.stringify([a.circle_id,b.circle_id,a.member_ids,b.member_ids]);
function pairs(args){
 const groups=readSocialCircleHints({...args,previous:args.circles}).sort((a,b)=>a.circle_id.localeCompare(b.circle_id));
 const result=[];
 for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
  const a=groups[i],b=groups[j],shared=a.member_ids.filter(id=>b.member_ids.includes(id));
  // Nested memberships do not supply two independently represented circles.
  if(shared.length===a.member_ids.length||shared.length===b.member_ids.length)continue;
  const union=sort([...new Set([...a.member_ids,...b.member_ids])]);
  result.push({a,b,shared,union,signature:signature(a,b)});
 }
 return result;
}
function read(previous,worldId,cityMs){
 if(previous==null)return {version:1,items:[]};
 if(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>MAX)return null;
 const used=new Set(),items=[];
 for(const p of previous.items){
  const a=ids(p?.membersA),b=ids(p?.membersB);
  if(!a||!b||p.worldId!==worldId||!hex(p.circleA)||!hex(p.circleB)||p.circleA>=p.circleB||!kinds.has(p.kind)||!time(p.at)||p.at>cityMs||typeof p.evidence!=="string"||used.has(p.evidence)||new Set([...a,...b]).size>4||a.every(id=>b.includes(id))||b.every(id=>a.includes(id)))return null;
  if(p.kind==="meeting"?(!p.evidence.startsWith("meeting:")||!hex(p.evidence.slice(8))||!activities.has(p.activity)):(!p.evidence.startsWith("worldlife:"+worldId+":")||p.evidence.length>300))return null;
  used.add(p.evidence);items.push({worldId,circleA:p.circleA,circleB:p.circleB,membersA:a,membersB:b,kind:p.kind,at:p.at,evidence:p.evidence,...(p.kind==="meeting"?{activity:p.activity}:{})});
 }
 return {version:1,items};
}
const belongs=(e,p)=>e.circleA===p.a.circle_id&&e.circleB===p.b.circle_id&&same(e.membersA,p.a.member_ids)&&same(e.membersB,p.b.member_ids);
const current=(items,p)=>items.filter(e=>belongs(e,p)).sort((a,b)=>b.at-a.at);
const unresolved=history=>history.find(e=>e.kind==="disagreement"||e.kind==="reconciliation")?.kind==="disagreement";
export function readCircleDynamicsHints({previous,circles,characters,worldId,cityMs,occupiedIds=[]}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return [];
 const state=read(previous,worldId,cityMs);
 if(!state)return [];
 return pairs({circles,characters,worldId,cityMs,occupiedIds}).map(p=>{
  const history=current(state.items.filter(e=>cityMs-e.at<=30*DAY),p);
  return {circle_ids:[p.a.circle_id,p.b.circle_id],member_ids:p.union,shared_member_ids:p.shared,can_meet_as_full_groups:p.union.length<=4,shared_theme:p.a.theme===p.b.theme,
   confirmed_joint_meetings:history.filter(e=>e.kind==="meeting").length,
   unresolved_disagreement:unresolved(history),recent_interactions:history.slice(0,3).map(e=>({kind:e.kind,at:new Date(e.at).toISOString()}))};
 }).sort((a,b)=>Number(b.unresolved_disagreement)-Number(a.unresolved_disagreement)||b.confirmed_joint_meetings-a.confirmed_joint_meetings||b.shared_member_ids.length-a.shared_member_ids.length).slice(0,24);
}
export function advanceCircleDynamics({previous,circles,characters,worldId,cityMs,occupiedIds=[],proposals,savedRows,runKey,realStart,realEnd,verifiedResults}={}){
 if(!key(worldId)||!time(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const state=read(previous,worldId,cityMs);
 if(!state)return previous;
 state.items=state.items.filter(e=>cityMs-e.at<=30*DAY);
 const possible=pairs({circles,characters,worldId,cityMs,occupiedIds}).filter(p=>p.union.length<=4);
 const used=new Set(state.items.map(e=>e.evidence));
 const add=(p,kind,at,evidence,activity)=>{
  if(used.has(evidence)||state.items.length>=MAX)return false;
  state.items.push({worldId,circleA:p.a.circle_id,circleB:p.b.circle_id,membersA:p.a.member_ids,membersB:p.b.member_ids,kind,at,evidence,...(activity?{activity}:{})});
  used.add(evidence);return true;
 };
 // If several different pairs could explain the same gathering, do not
 // invent a specific inter-circle meeting without unambiguous membership.
 for(const r of Array.isArray(verifiedResults)?verifiedResults.slice(0,24):[]){
  const at=Date.parse(r?.ends_at),start=Date.parse(r?.starts_at);
  if(r?.status!=="completed"||!activities.has(r.activity)||!time(start)||!time(at)||start>=at||at>cityMs||cityMs-at>DAY||!hex(r.plan_id)||!ids(r.participant_ids)||groupPlanId(r)!==r.plan_id)continue;
  const candidates=possible.filter(p=>same(r.participant_ids,p.union));
  if(candidates.length!==1)continue;
  const p=candidates[0];
  const records=circles?.items||[];
  if([p.a,p.b].some(g=>!records.some(c=>c.id===g.circle_id&&c.updatedAt<=start)))continue;
  add(p,"meeting",at,"meeting:"+r.plan_id,r.activity);
 }
 const evidence=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")&&time(realStart)&&time(realEnd)&&realStart<=realEnd?savedRows.slice(0,24):[];
 const candidates=Array.isArray(proposals)?proposals.slice(0,8):[];
 let added=0;
 for(const p of possible){
  if(added>=2)break;
  const matches=candidates.filter(x=>same(x?.circle_ids,[p.a.circle_id,p.b.circle_id]));
  if(matches.length!==1)continue;
  const x=matches[0];
  if(!["cooperation","disagreement","reconciliation"].includes(x.kind)||typeof x.event_description!=="string"||!x.event_description.trim()||!same(x.participant_ids,p.union))continue;
  const history=current(state.items,p);
  // A reconciliation requires a recorded disagreement in this composition.
  if(x.kind==="reconciliation"&&!unresolved(history))continue;
  if(x.kind==="disagreement"&&unresolved(history))continue;
  if(history.some(e=>e.kind!=="meeting"&&e.at===cityMs))continue;
  const events=evidence.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&typeof e.event_key==="string"&&e.event_key.startsWith(runKey+":event:")&&e.event_key.length<=300&&e.description===x.event_description.trim()&&same(e.participant_ids,p.union)&&same(e.known_by,p.union)&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realEnd);
  if(events.length===1&&add(p,x.kind,cityMs,events[0].event_key))added++;
 }
 return state;
}
