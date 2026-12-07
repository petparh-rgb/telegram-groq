// Familiarity is evidence of prior ordinary conversation, not affection,
// agreement, consent or a claim that the residents are currently together.
const DAY=86400000,MAX=128;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const age=v=>/^\d{1,3}$/.test(String(v??"").trim())&&Number(v)>=18&&Number(v)<=120;
const pairKey=ids=>JSON.stringify([...ids].sort());
const adult=c=>key(String(c?.id??""))&&age(c.age)&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс";
function validEntry(e,roster,worldId,now){
 return e?.worldId===worldId&&typeof e.eventKey==="string"&&e.eventKey.startsWith("lw-public-dialogue:"+worldId+":")&&/^[a-f0-9]{32}$/.test(e.eventKey.split(":").at(-1))&&Number.isSafeInteger(e.at)&&e.at<=now&&e.at>=now-30*DAY&&Array.isArray(e.ids)&&e.ids.length>=2&&e.ids.length<=4&&new Set(e.ids).size===e.ids.length&&e.ids.every(id=>roster.has(id));
}
function scopedRows(rows,roster,worldId,now){
 const found=new Map(),conflicts=new Set();
 for(const e of rows){
  if(!validEntry(e,roster,worldId,now))continue;
  const item={worldId,eventKey:e.eventKey,at:e.at,ids:[...e.ids].sort()};
  const old=found.get(e.eventKey);
  if(old&&JSON.stringify(old)!==JSON.stringify(item))conflicts.add(e.eventKey);
  else if(!old)found.set(e.eventKey,item);
 }
 return [...found.values()].filter(e=>!conflicts.has(e.eventKey)).sort((a,b)=>a.at-b.at||a.eventKey.localeCompare(b.eventKey)).slice(-MAX);
}
export function advanceSocialExperience({previous,savedRows,characters,occupiedIds=[],worldId,realMs}={}){
 if(!key(worldId)||!Number.isSafeInteger(realMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 if(previous!=null&&(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>MAX))return previous;
 const roster=new Set(characters.filter(adult).slice(0,100).map(c=>String(c.id))),blocked=new Set(occupiedIds.map(String));
 const additions=[];
 for(const e of Array.isArray(savedRows)?savedRows.slice(0,24):[]){
  if(e?.world_id!==worldId||e.event_type!=="offscreen"||!Array.isArray(e.participant_ids)||!Array.isArray(e.known_by)||e.participant_ids.some(id=>blocked.has(id))||pairKey(e.participant_ids)!==pairKey(e.known_by))continue;
  additions.push({worldId,eventKey:e.event_key,at:Date.parse(e.occurred_at),ids:e.participant_ids});
 }
 return {version:1,items:scopedRows([...(previous?.items||[]),...additions],roster,worldId,realMs)};
}
export function buildFamiliarityWeights({experience,characters,worldId,realMs}={}){
 const weights=new Map();
 if(!key(worldId)||!Number.isSafeInteger(realMs)||!Array.isArray(characters)||experience?.version!==1||!Array.isArray(experience.items)||experience.items.length>MAX)return weights;
 const roster=new Set(characters.filter(adult).slice(0,100).map(c=>String(c.id)));
 for(const e of scopedRows(experience.items,roster,worldId,realMs)){
  for(let i=0;i<e.ids.length;i++)for(let j=i+1;j<e.ids.length;j++){
   const k=pairKey([e.ids[i],e.ids[j]]);
   // Up to 0.12 extra ranking preference, never a relationship mutation.
   const increment=realMs-e.at<=7*DAY?.04:.02;
   weights.set(k,Math.min(.12,(weights.get(k)||0)+increment));
  }
 }
 return weights;
}
