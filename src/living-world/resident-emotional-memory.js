// Directional, bounded emotional impressions of ordinary recorded dialogue.
// Not a personality change, a relationship edit or evidence of agreement.
const DAY=86400000,MAX=128;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const age=v=>/^\d{1,3}$/.test(String(v??"").trim())&&Number(v)>=18&&Number(v)<=120;
const rosterOf=characters=>new Set(characters.filter(c=>key(String(c?.id??""))&&age(c.age)&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс").slice(0,100).map(c=>String(c.id)));
const sorted=ids=>JSON.stringify([...ids].sort());
const signs={positive:1,negative:-1};
const validEventKey=(k,worldId)=>typeof k==="string"&&k.startsWith("lw-public-dialogue:"+worldId+":")&&/^[a-f0-9]{32}$/.test(k.slice(("lw-public-dialogue:"+worldId+":").length));
function clean(rows,roster,worldId,now){
 const found=new Map(),conflicts=new Set();
 for(const r of rows){
  if(r?.worldId!==worldId||!validEventKey(r.eventKey,worldId)||!roster.has(r.actorId)||!roster.has(r.targetId)||r.actorId===r.targetId||!Object.hasOwn(signs,r.impression)||!Number.isSafeInteger(r.at)||r.at>now||r.at<now-30*DAY)continue;
  const item={worldId,eventKey:r.eventKey,actorId:r.actorId,targetId:r.targetId,impression:r.impression,at:r.at};
  const id=JSON.stringify([item.eventKey,item.actorId,item.targetId]),old=found.get(id);
  if(old&&JSON.stringify(old)!==JSON.stringify(item))conflicts.add(id);
  else if(!old)found.set(id,item);
 }
 return [...found].filter(([id])=>!conflicts.has(id)).map(([,r])=>r).sort((a,b)=>a.at-b.at||a.eventKey.localeCompare(b.eventKey)||a.actorId.localeCompare(b.actorId)||a.targetId.localeCompare(b.targetId)).slice(-MAX);
}
export function advanceEmotionalMemory({previous,proposals,dialogueRows,savedRows,characters,occupiedIds=[],worldId,realMs}={}){
 if(!key(worldId)||!Number.isSafeInteger(realMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 if(previous!=null&&(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>MAX))return previous;
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String)),added=[];
 const inputs=Array.isArray(proposals)?proposals.slice(0,8):[];
 const saved=Array.isArray(savedRows)?savedRows:[];
 for(const row of Array.isArray(dialogueRows)?dialogueRows.slice(0,2):[]){
  const ids=row?.participant_ids,at=Date.parse(row?.occurred_at);
  if(row?.world_id!==worldId||row.event_type!=="offscreen"||!validEventKey(row.event_key,worldId)||!Number.isSafeInteger(at)||at>realMs||!Array.isArray(ids)||ids.length<2||ids.length>4||new Set(ids).size!==ids.length||ids.some(id=>!roster.has(id)||blocked.has(id)))continue;
  const matches=saved.filter(e=>e?.event_key===row.event_key);
  if(matches.length!==1)continue;
  const e=matches[0];
  if(e.world_id!==worldId||e.source_story_id!==row.source_story_id||e.event_type!=="offscreen"||e.description!==row.description||Date.parse(e.occurred_at)!==at||!Array.isArray(e.participant_ids)||!Array.isArray(e.known_by)||sorted(e.participant_ids)!==sorted(ids)||sorted(e.known_by)!==sorted(ids))continue;
  const p=inputs.filter(x=>x?.plan_id===row.event_key.split(":").at(-1));
  if(p.length!==1||!Array.isArray(p[0].impressions))continue;
  const entries=p[0].impressions.slice(0,12);
  for(const entry of entries){
   if(!ids.includes(entry?.actor_id)||!ids.includes(entry?.target_id)||entry.actor_id===entry.target_id||!Object.hasOwn(signs,entry.impression))continue;
   if(entries.filter(x=>x?.actor_id===entry.actor_id&&x.target_id===entry.target_id).length!==1)continue;
   added.push({worldId,eventKey:row.event_key,actorId:entry.actor_id,targetId:entry.target_id,impression:entry.impression,at});
  }
 }
 return {version:1,items:clean([...(previous?.items||[]),...added],roster,worldId,realMs)};
}
export function buildEmotionalPreferenceWeights({memory,characters,worldId,realMs}={}){
 const weights=new Map(),directional=new Map();
 if(!key(worldId)||!Number.isSafeInteger(realMs)||!Array.isArray(characters)||memory?.version!==1||!Array.isArray(memory.items)||memory.items.length>MAX)return weights;
 for(const e of clean(memory.items,rosterOf(characters),worldId,realMs)){
  const id=JSON.stringify([e.actorId,e.targetId]);
  const v=signs[e.impression]*(realMs-e.at<=7*DAY?.06:.03);
  directional.set(id,(directional.get(id)||0)+v);
 }
 for(const [id,value] of directional){
  const pair=sorted(JSON.parse(id)),bounded=Math.max(-.12,Math.min(.12,value));
  weights.set(pair,(weights.get(pair)||0)+bounded);
 }
 for(const [id,value] of weights)weights.set(id,Math.max(-.18,Math.min(.12,value)));
 return weights;
}

// A repair opportunity is a suggestion, not a decision, invitation or
// evidence of reconciliation. An earlier rejection always takes precedence.
export function buildRepairOpportunity({memory,characters,worldId,realMs,cityMs,relationshipRows,occupiedIds=[],invitations,plans=[]}={}){
 if(!key(worldId)||!Number.isSafeInteger(realMs)||!Number.isSafeInteger(cityMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds)||!Array.isArray(relationshipRows)||!Array.isArray(plans)||!["snapshot_available","not_recorded"].includes(invitations?.status)||!Array.isArray(invitations.items)||memory?.version!==1||!Array.isArray(memory.items)||memory.items.length>MAX)return null;
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String));
 const rows=clean(memory.items,roster,worldId,realMs);
 const latest=new Map();
 for(const e of rows){
  const pair=JSON.stringify([e.actorId,e.targetId]),prior=latest.get(pair);
  if(!prior||e.at>prior.at)latest.set(pair,e);
  else if(e.at===prior.at&&e.impression!==prior.impression)latest.set(pair,{...e,impression:"ambiguous"});
 }
 const metric=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100;
 const viable=(a,b)=>{
  const candidates=relationshipRows.filter(r=>r?.character_id===a&&r.target_character_id===b);
  return candidates.length===1&&metric(candidates[0].trust)&&metric(candidates[0].tension)&&Number(candidates[0].trust)>=35&&Number(candidates[0].tension)<=65;
 };
 for(const e of [...latest.values()].sort((a,b)=>a.at-b.at||a.actorId.localeCompare(b.actorId)||a.targetId.localeCompare(b.targetId))){
  const a=e.actorId,b=e.targetId;
  if(e.impression!=="negative"||realMs-e.at<DAY||realMs-e.at>14*DAY||blocked.has(a)||blocked.has(b)||!viable(a,b)||!viable(b,a))continue;
  // Don't restart a pair with a more recent positive or ambiguous impression.
  const reverse=latest.get(JSON.stringify([b,a]));
  if(reverse&&reverse.at>=e.at&&reverse.impression!=="negative")continue;
  const samePair=(x,y)=>(x===a&&y===b)||(x===b&&y===a);
  if(invitations.items.some(r=>samePair(r.hostId,r.guestId)))continue;
  if(plans.some(p=>Array.isArray(p?.participant_ids)&&p.participant_ids.includes(a)&&p.participant_ids.includes(b)&&Date.parse(p.ends_at)>cityMs))continue;
  return {host_id:a,guest_id:b};
 }
 return null;
}
