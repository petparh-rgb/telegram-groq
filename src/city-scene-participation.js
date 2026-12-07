// Staged service-side guard: use only fresh server snapshots under the shared
// chat/city/world locks. This module never writes, moves or speaks for anyone.
import {eligibleSceneTravelStory} from "./city-scene-travel.js";
import {projectWorldLocation} from "./city-world-location.js";
import {cityClockPending} from "./city-clock.js";
import {normalizeParticipationIntervals} from "./story-participation-intervals.js";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validCursor=id=>typeof id==="string"&&/^[1-9][0-9]{0,18}$/.test(id)&&BigInt(id)<=9223372036854775807n;
const validProfile=p=>p&&/^\d{1,3}$/.test(String(p.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120&&
 typeof p.name==="string"&&p.name.trim()&&!["макс","max"].includes(p.name.trim().toLocaleLowerCase("ru-RU"));
export function prepareSceneParticipation({story,chatId,worldId,activeId,storyState,currentId,world,roster,ledger,characterId,action,lastId,currentCursor,expectedIds,realMs,blocked=true}={}){
 const fail=reason=>({ok:false,reason});
 if(blocked!==false||!eligibleSceneTravelStory({story,chatId,worldId,activeId,storyState,currentId,blocked})||
 !uuid.test(String(worldId||""))||!String(chatId??"").trim())return fail("story_unavailable");
 if(!["leave","return"].includes(action)||typeof characterId!=="string"||!uuid.test(characterId))return fail("invalid_request");
 if(!validCursor(lastId)||lastId!==currentCursor)return fail("history_changed");
 if(!Number.isSafeInteger(realMs)||realMs<0||!Number.isFinite(new Date(realMs).getTime())||
 !world||cityClockPending(world)||world.pending_incoming_call)return fail("world_unavailable");
 const members=storyState.occupiedIds;
 if(!Array.isArray(members)||members.length<1||members.length>10||new Set(members).size!==members.length||
 !members.every(id=>typeof id==="string"&&uuid.test(id))||!Array.isArray(expectedIds)||
 expectedIds.length!==members.length||new Set(expectedIds).size!==expectedIds.length||!members.every(id=>expectedIds.includes(id)))return fail("roster_changed");
 if(!(ledger instanceof Map)||!ledger.size||ledger.size>1000)return fail("ledger_unavailable");
 const open=new Set();
 try{
  for(const [id,rows] of ledger){
   if(typeof id!=="string"||!uuid.test(id))return fail("ledger_unavailable");
   const intervals=normalizeParticipationIntervals(rows);
   if(intervals.at(-1).left===null)open.add(id);
  }
 }catch{return fail("ledger_unavailable");}
 if(open.size!==members.length||!members.every(id=>open.has(id)))return fail("roster_changed");
 if(action==="leave"){
  if(!open.has(characterId))return fail("not_active");
  if(members.length===1)return fail("last_participant");
 }else{
  if(open.has(characterId))return fail("already_active");
  if(!ledger.has(characterId))return fail("not_previous_participant");
  if(members.length>=10)return fail("roster_full");
 }
 if(!Array.isArray(roster)||roster.length>100)return fail("roster_unavailable");
 for(const id of new Set([...members,characterId])){
  const profiles=roster.filter(p=>String(p?.id??"")===id);
  if(profiles.length!==1||!validProfile(profiles[0]))return fail("roster_unavailable");
  const p=world.per_character?.[id];
  if(!p||p.private_zone_id||p.shared_home_at||p.living_world_trip_id||world.living_world_execution?.journeys?.[id]||
   projectWorldLocation({world_state:world},id,new Date(realMs))?.locationId!==currentId)return fail("presence_unconfirmed");
 }
 return {ok:true,rpcArgs:{p_chat_id:String(chatId),p_world_id:worldId,p_story_id:String(story.id),p_character_id:characterId,p_action:action,p_last_message_id:lastId}};
}
