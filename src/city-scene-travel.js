// A scene travel proposal is a draft, not a movement, acceptance or arrival.
import {validateCityMove} from "./city-navigation.js";
import {isPublicMovementLocation} from "./city-world-location.js";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function eligibleSceneTravelStory({story,chatId,worldId,activeId,storyState,currentId,blocked=false}={}){
 if(blocked||!storyState?.active||storyState.uncertain||!storyState.occupiedIds?.length||
 !uuid.test(String(activeId||""))||!story||story.adult_mode!==false||
 String(story.id)!==String(activeId)||String(story.world_id)!==String(worldId)||
 String(story.chat_id)!==String(chatId)||!isPublicMovementLocation(currentId))return null;
 return String(story.id);
}
export function sceneTravelNeighbors(currentId,cityNow){
 if(!isPublicMovementLocation(currentId)||!(cityNow instanceof Date)||!Number.isFinite(cityNow.getTime()))return [];
 // Use the canonical graph; do not infer a shortcut or allow restricted rooms.
 return CITY_PUBLIC_IDS.filter(id=>id!==currentId&&isPublicMovementLocation(id)&&validateCityMove(currentId,id,cityNow));
}
import {CITY_LOCATIONS} from "./city-navigation.js";
const CITY_PUBLIC_IDS=CITY_LOCATIONS.map(l=>l.id);
