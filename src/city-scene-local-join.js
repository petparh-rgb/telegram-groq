// Nearby joining is an explicit author action in an ordinary public scene.
// A schedule, membership or historical location alone never establishes co-location.
import {eligibleSceneTravelStory} from "./city-scene-travel.js";
import {isPublicMovementLocation,projectWorldLocation} from "./city-world-location.js";
import {cityClockPending} from "./city-clock.js";
import {isSofiaHomeMorning} from "./shared-home-presence.js";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function nearbySceneJoinCandidates({story,chatId,worldId,activeId,storyState,currentId,world,roster,realMs,cityMs,blocked=false}={}){
 if(!eligibleSceneTravelStory({story,chatId,worldId,activeId,storyState,currentId,blocked})||
 !isPublicMovementLocation(currentId)||!world||cityClockPending(world)||world.pending_incoming_call||
 !Number.isSafeInteger(realMs)||!Number.isSafeInteger(cityMs)||
 !Number.isFinite(new Date(realMs).getTime())||!Number.isFinite(new Date(cityMs).getTime())||
 !Array.isArray(roster)||roster.length>100)return [];
 const cityNow=new Date(cityMs),now=new Date(realMs);
 if((currentId==="nightclub"||currentId.startsWith("club"))&&cityNow.getUTCHours()>=6&&cityNow.getUTCHours()<22)return [];
 const members=storyState.occupiedIds;
 if(!Array.isArray(members)||members.length<1||members.length>=10||new Set(members).size!==members.length)return [];
 const profiles=new Map(roster.filter(p=>uuid.test(String(p?.id||""))&&/^\d{1,3}$/.test(String(p.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120&&!["макс","max"].includes(String(p.name??"").trim().toLocaleLowerCase("ru-RU"))).map(p=>[String(p.id),p]));
 const present=id=>{
  const p=world.per_character?.[id],profile=profiles.get(id);
  return Boolean(profile&&p&&!p.private_zone_id&&!p.shared_home_at&&!p.living_world_trip_id&&!world.living_world_execution?.journeys?.[id]&&
   !isSofiaHomeMorning(profile,cityNow)&&projectWorldLocation({world_state:world},id,now)?.locationId===currentId);
 };
 if(!members.every(present))return [];
 const occupied=new Set(members);
 return [...profiles.keys()].filter(id=>!occupied.has(id)&&present(id)).sort().map(characterId=>({characterId,locationId:currentId}));
}
