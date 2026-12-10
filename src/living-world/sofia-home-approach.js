import {citySofiaId} from "../city-sofia-wardrobe.js";
import {isPostShowerPosition} from "../city-shower-scene.js";
import {cityAllowsLocalConversationInitiative,canResidentStartCityConversation} from "../city-initiative.js";
import {readCityClock} from "../city-clock.js";

const dayMs=86_400_000;
const dwellMs=60_000;
const roomActivity="Зашла поговорить с Максом";

export function planSofiaHomeApproach({worldId,world,cityMs,realMs,presence}){
 const person=world?.per_character?.[citySofiaId],pos=presence?.position;
 const at=Date.parse(pos?.updated_at||""),day=Math.floor(cityMs/dayMs);
 if(readCityClock(world?.city_clock)?.paused||!isPostShowerPosition(world,realMs)||
    String(pos?.world_id||"")!==String(worldId)||!cityAllowsLocalConversationInitiative(pos?.location_id)||
    !Number.isFinite(at)||realMs-at<dwellMs||person?.sofia_home_approach_day===day||
    !canResidentStartCityConversation(presence?.relation,person?.current_mood))return null;
 return {locationId:pos.location_id,playerAt:new Date(at).toISOString(),day};
}

export function isSofiaHomeApproachTrip(id,trip){
 const intent=trip?.sofia_home_approach;
 return id===citySofiaId&&intent?.locationId===trip.toId&&cityAllowsLocalConversationInitiative(trip.toId)&&
   Number.isSafeInteger(intent.day)&&Number.isFinite(Date.parse(intent.playerAt||""))&&trip.fromId==="homebathroom";
}

export function isSofiaAvailableAfterApproach(person,realMs){
 const arrival=person?.city_npc_home_arrival,at=Date.parse(arrival?.at||"");
 return Boolean(arrival?.intent==="sofia_home_approach"&&person?.private_zone_id===arrival.locationId&&
   realMs>=at&&realMs-at<180_000);
}

export const sofiaHomeApproachActivity=roomActivity;
