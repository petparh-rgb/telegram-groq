import {normalizeParticipationIntervals} from "./story-participation-intervals.js";
// A missing ledger is legacy only when no rows exist. A partially initialized
// ledger is an error, never a fallback to unrestricted story knowledge.
export async function readParticipationLedger(db,storyId,activeIds){
 if(typeof db!=="function"||!storyId||!Array.isArray(activeIds)||!activeIds.length)throw Error("Invalid participation scope");
 const rows=await db("story_participation_intervals",{
  story_id:"eq."+String(storyId),
  select:"story_id,character_id,joinedMessageId:joined_message_id::text,leftMessageId:left_message_id::text,source",
  limit:"1001"
 });
 if(!Array.isArray(rows)||rows.length>1000)throw Error("Participation ledger unavailable");
 if(!rows.length)return null;
 const byCharacter=new Map();
 for(const row of rows){
  if(String(row.story_id)!==String(storyId)||!row.character_id)throw Error("Participation scope mismatch");
  const id=String(row.character_id);
  if(!byCharacter.has(id))byCharacter.set(id,[]);
  byCharacter.get(id).push({source:row.source,joinedMessageId:row.joinedMessageId,leftMessageId:row.leftMessageId});
 }
 const open=new Set();
 for(const [id,intervalRows] of byCharacter){
  const intervals=normalizeParticipationIntervals(intervalRows);
  if(intervals.at(-1).left===null)open.add(id);
 }
 const expected=new Set(activeIds.map(String));
 if(expected.size!==activeIds.length||expected.size!==open.size||[...expected].some(id=>!open.has(id)))throw Error("Participation roster mismatch");
 return byCharacter;
}
export async function loadHistoricalParticipants({ledger,activeCharacters,loadCharacters}){
 if(ledger===null)return activeCharacters;
 const activeById=new Map(activeCharacters.map(c=>[String(c.id),c]));
 const missing=[...ledger.keys()].filter(id=>!activeById.has(id));
 if(missing.length){
  const historical=await loadCharacters(missing);
  if(!Array.isArray(historical)||historical.length!==missing.length)throw Error("Historical identities unavailable");
  const remaining=new Set(missing);
  for(const c of historical){
   if(!c||!c.id||!remaining.delete(String(c.id)))throw Error("Historical identities unavailable");
  }
  if(remaining.size)throw Error("Historical identities unavailable");
  for(const c of historical)activeById.set(String(c.id),c);
 }
 return [...ledger.keys()].map(id=>activeById.get(id));
}
