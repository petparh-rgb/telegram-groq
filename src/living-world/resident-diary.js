// The existing durable event ledger is the diary. Read it per resident;
// never duplicate its rows, invent entries or share one resident's cache.
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const SELECT="id,world_id,event_key,description,participant_ids,known_by,occurred_at,importance,source_story_id";
export function mergeResidentDiaryRows(recent,important,{worldId,actorId}={}){
 if(!key(worldId)||!key(actorId))return [];
 const byId=new Map(),conflicts=new Set();
 const rows=[...(Array.isArray(recent)?recent.slice(0,200):[]),...(Array.isArray(important)?important.slice(0,100):[])];
 for(const row of rows){
  if(!row||row.world_id!=null&&row.world_id!==worldId||!Array.isArray(row.known_by)||!row.known_by.includes(actorId)||typeof row.description!=="string"||!row.description.trim()||!Number.isFinite(Date.parse(row.occurred_at)))continue;
  const signature=JSON.stringify([row.description,row.occurred_at,row.source_story_id??null,row.importance??null,[...(Array.isArray(row.participant_ids)?row.participant_ids:[])].sort(),[...row.known_by].sort()]);
  const id=typeof row.event_key==="string"&&row.event_key?"key:"+row.event_key:typeof row.id==="string"&&row.id?"id:"+row.id:"legacy:"+signature;
  if(byId.has(id)&&byId.get(id).signature!==signature)conflicts.add(id);
  else if(!byId.has(id))byId.set(id,{signature,row});
 }
 return [...byId].filter(([id])=>!conflicts.has(id)).map(([,entry])=>entry.row);
}
export async function loadResidentDiary(db,worldId,actorId){
 if(typeof db!=="function"||!key(worldId)||!key(actorId))return [];
 const scope={world_id:"eq."+worldId,known_by:"cs."+JSON.stringify([actorId]),select:SELECT};
 const [recent,important]=await Promise.all([
  db("bot_world_events",{...scope,order:"occurred_at.desc,id.desc",limit:"200"}),
  db("bot_world_events",{...scope,importance:"gte.4",order:"importance.desc,occurred_at.desc,id.desc",limit:"100"})
 ]);
 return mergeResidentDiaryRows(recent,important,{worldId,actorId});
}
