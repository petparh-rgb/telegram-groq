// Personal development is a bounded record of lived experiences, not a
// rewrite of authored personality, preferences, relationships or consent.
const DAY=86400000,MAX=300,PER_ACTOR=24;
const topics=new Set(["walking","reading","learning","fitness","creative","cooking","socializing","shopping","rest"]);
const lessons=new Set(["prepare","pace","practice","ask_for_help","allow_time","check_details","try_alternative"]);
const outcomes=new Set(["positive","negative","neutral"]);
const places={cafe:["reading","learning","socializing"],park:["walking","fitness","rest"],waterfront:["walking","rest"],mall:["shopping"],restaurant:["socializing"]};
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const rosterOf=characters=>new Set(characters.filter(c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&String(c.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс").slice(0,100).map(c=>String(c.id)));
const evidence=(v,w)=>typeof v==="string"&&v.startsWith("worldlife:"+w+":")&&v.length<=300;
function read(previous,worldId,realMs){
 if(previous==null)return [];
 if(previous.version!==1||!Array.isArray(previous.items)||previous.items.length>MAX)return null;
 const used=new Set(),counts=new Map(),rows=[];
 for(const x of previous.items){
  if(x?.worldId!==worldId||!key(x.actorId)||!topics.has(x.topic)||!outcomes.has(x.outcome)||!(x.lesson===null||lessons.has(x.lesson))||!time(x.at)||x.at>realMs||!evidence(x.eventKey,worldId)||used.has(x.eventKey))return null;
  const n=(counts.get(x.actorId)||0)+1;
  if(n>PER_ACTOR)return null;
  counts.set(x.actorId,n);used.add(x.eventKey);
  rows.push({worldId,actorId:x.actorId,topic:x.topic,outcome:x.outcome,lesson:x.lesson,at:x.at,eventKey:x.eventKey});
 }
 return rows;
}
function summarize(rows,actorId,realMs){
 const personal=rows.filter(x=>x.actorId===actorId&&realMs-x.at<=90*DAY);
 const result=[];
 for(const topic of topics){
  const r=personal.filter(x=>x.topic===topic),positive=r.filter(x=>x.outcome==="positive").length,negative=r.filter(x=>x.outcome==="negative").length;
  if(!r.length)continue;
  const distinctDays=sign=>new Set(r.filter(x=>x.outcome===sign).map(x=>Math.floor(x.at/DAY))).size;
  const weighted=r.reduce((n,x)=>n+(x.outcome==="positive"?1:x.outcome==="negative"?-1:0)*(realMs-x.at<=30*DAY?1:.5),0);
  const signal=distinctDays("positive")>=2&&weighted>=1.5?"emerging_interest":distinctDays("negative")>=2&&weighted<=-1.5?"reconsider":"exploring";
  result.push({topic,positive,negative,signal,weight:Math.max(-2,Math.min(2,weighted)),lessons:[...new Set(r.filter(x=>x.lesson!==null).sort((a,b)=>b.at-a.at).map(x=>x.lesson))].slice(0,3)});
 }
 return result;
}
export function readDevelopmentHints({previous,characters,worldId,realMs,occupiedIds=[]}={}){
 if(!key(worldId)||!time(realMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return {};
 const rows=read(previous,worldId,realMs);
 if(!rows)return {};
 const blocked=new Set(occupiedIds.map(String)),out={};
 for(const id of rosterOf(characters)){
  if(blocked.has(id))continue;
  const data=summarize(rows,id,realMs).map(({weight,...x})=>x);
  if(data.length)out[id]=data;
 }
 return out;
}
export function readDevelopmentLocationWeights({previous,actorId,worldId,realMs}={}){
 if(!key(worldId)||!key(actorId)||!time(realMs))return {};
 const rows=read(previous,worldId,realMs);
 if(!rows)return {};
 const summary=summarize(rows,actorId,realMs),out={};
 for(const [place,related] of Object.entries(places)){
  const weights=summary.filter(x=>related.includes(x.topic)&&x.signal!=="exploring").map(x=>x.weight);
  if(weights.length)out[place]=Math.max(-2,Math.min(2,weights.reduce((a,b)=>a+b,0)));
 }
 return out;
}
export function advanceDevelopment({previous,characters,worldId,realMs,realStart,occupiedIds=[],proposals,savedRows,runKey}={}){
 if(!key(worldId)||!time(realMs)||!time(realStart)||realStart>realMs||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const old=read(previous,worldId,realMs);
 if(!old)return previous;
 const roster=rosterOf(characters),blocked=new Set(occupiedIds.map(String));
 const rows=old.filter(x=>realMs-x.at<=90*DAY),used=new Set(rows.map(x=>x.eventKey));
 const events=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")?savedRows.slice(0,24):[];
 const candidates=Array.isArray(proposals)?proposals.slice(0,8):[];
 let added=0;
 for(const p of candidates){
  if(added>=3)break;
  const id=p?.actor_id;
  if(!roster.has(id)||blocked.has(id)||!topics.has(p.topic)||!outcomes.has(p.outcome)||!(p.lesson==null||lessons.has(p.lesson))||typeof p.event_description!=="string"||!p.event_description.trim()||candidates.filter(x=>x?.actor_id===id).length!==1)continue;
  const matches=events.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&evidence(e.event_key,worldId)&&e.event_key.startsWith(runKey+":event:")&&e.description===p.event_description.trim()&&Array.isArray(e.participant_ids)&&e.participant_ids.length===1&&e.participant_ids[0]===id&&Array.isArray(e.known_by)&&e.known_by.length===1&&e.known_by[0]===id&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realMs);
  if(matches.length!==1||used.has(matches[0].event_key))continue;
  const e=matches[0];
  rows.push({worldId,actorId:id,topic:p.topic,outcome:p.outcome,lesson:p.lesson??null,at:Date.parse(e.occurred_at),eventKey:e.event_key});
  used.add(e.event_key);added++;
 }
 const counts=new Map();
 const bounded=rows.sort((a,b)=>b.at-a.at||a.eventKey.localeCompare(b.eventKey)).filter(x=>{
  const n=(counts.get(x.actorId)||0)+1;counts.set(x.actorId,n);return n<=PER_ACTOR;
 }).slice(0,MAX);
 return {version:1,items:bounded};
}
