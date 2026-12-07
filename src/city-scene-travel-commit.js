// Prepare a neutral, author-confirmed public scene move. No implicit acceptance,
// private destinations, schedule-based attendance or automatic message parsing.
import {eligibleSceneTravelStory,sceneTravelNeighbors} from "./city-scene-travel.js";
import {projectWorldLocation,updatePublicMovement} from "./city-world-location.js";
import {cityClockPending} from "./city-clock.js";
import {getCityLocation} from "./city-navigation.js";
import {validStoryCursor} from "./city-story-dialogue.js";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function prepareSceneTravelCommit({story,chatId,worldId,activeId,storyState,currentId,to,world,roster,confirmedIds,lastId,currentCursor,realMs,cityMs,blocked=false}={}){
 const fail=reason=>({ok:false,reason});
 if(!eligibleSceneTravelStory({story,chatId,worldId,activeId,storyState,currentId,blocked})||!uuid.test(String(worldId||"")))return fail("story_unavailable");
 if(!Number.isSafeInteger(realMs)||!Number.isSafeInteger(cityMs)||!Number.isFinite(new Date(realMs).getTime())||
 !Number.isFinite(new Date(cityMs).getTime())||!world||cityClockPending(world)||world.pending_incoming_call)return fail("world_unavailable");
 if(!validStoryCursor(lastId)||!lastId||lastId!==currentCursor)return fail("history_changed");
 if(!sceneTravelNeighbors(currentId,new Date(cityMs)).includes(to))return fail("route_unavailable");
 const members=storyState.occupiedIds;
 if(!Array.isArray(members)||members.length<1||members.length>10||new Set(members).size!==members.length||
 !Array.isArray(confirmedIds)||confirmedIds.length!==members.length||new Set(confirmedIds).size!==confirmedIds.length||
 !members.every(id=>uuid.test(id)&&confirmedIds.includes(id)))return fail("participants_unconfirmed");
 if(!Array.isArray(roster)||roster.length>100)return fail("roster_unavailable");
 const changes={},at=new Date(realMs).toISOString();
 for(const id of members){
  const profile=roster.find(p=>String(p.id)===id);
  if(!profile||!/^\d{1,3}$/.test(String(profile.age??""))||Number(profile.age)<18||Number(profile.age)>120||
    String(profile.name??"").trim().toLocaleLowerCase("ru-RU")==="макс")return fail("roster_unavailable");
  const person=world.per_character?.[id];
  const pos=projectWorldLocation({world_state:world},id,new Date(realMs));
  if(!person||person.private_zone_id||person.shared_home_at||person.living_world_trip_id||world.living_world_execution?.journeys?.[id]||
    pos?.locationId!==currentId)return fail("presence_unconfirmed");
  changes[id]={location:getCityLocation(to).name,public_location_id:to,public_location_at:at,
    living_world_last_public_position:{locationId:to,observedAt:at},
    public_movement:updatePublicMovement(person,to,at,true)};
 }
 return {ok:true,storyId:String(story.id),worldId,from:currentId,to,lastId,confirmedIds:[...members].sort(),at,changes,
  event:{type:"scene_travel",from:currentId,to,storyId:String(story.id),participantIds:[...members].sort(),recordedAt:at,source:"author_confirmed"}};
}
