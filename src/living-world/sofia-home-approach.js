import {readConfirmedPrivatePosition} from "../city-private-position.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {isPostShowerPosition,showerRoom} from "../city-shower-scene.js";
import {cityAllowsLocalConversationInitiative,canResidentStartCityConversation} from "../city-initiative.js";
import {readCityClock} from "../city-clock.js";

const dayMs=86_400_000;
const dwellMs=60_000;
const roomActivity="Зашла поговорить с Максом";
const ordinaryOrigin=id=>cityAllowsLocalConversationInitiative(id)||id==="homebedroom";

export function readSofiaHomeConversationOrigin(world,realMs){
 if(!Number.isSafeInteger(realMs)||readCityClock(world?.city_clock)?.paused)return null;
 const person=world?.per_character?.[citySofiaId];
 const encounter=world?.sofia_private_encounters?.at?.(-1);
 if(encounter?.sofiaId===citySofiaId&&!encounter.endedAt)return null;
 const origin=readConfirmedPrivatePosition(person,new Date(realMs));
 if(!origin)return null;
 // A bathroom stop itself is private; an ordinary room needs no shower event.
 if(origin.locationId===showerRoom)return isPostShowerPosition(world,realMs)?origin:null;
 const doing=String(person.current_activity||"").toLocaleLowerCase("ru-RU");
 return ordinaryOrigin(origin.locationId)&&!/(?:спит|заснула|принимает душ|туалет|на звонке)/u.test(doing)?origin:null;
}

export function planSofiaHomeApproach({worldId,world,cityMs,realMs,presence}){
 const person=world?.per_character?.[citySofiaId],pos=presence?.position;
 const at=Date.parse(pos?.updated_at||""),day=Math.floor(cityMs/dayMs);
 const origin=readSofiaHomeConversationOrigin(world,realMs);
 if(!origin||!Number.isSafeInteger(cityMs)||!worldId||
    String(pos?.world_id||"")!==String(worldId)||!cityAllowsLocalConversationInitiative(pos?.location_id)||origin.locationId===pos.location_id||
    !Number.isFinite(at)||realMs-at<dwellMs||person?.sofia_home_approach_day===day||
    !canResidentStartCityConversation(presence?.relation,person?.current_mood))return null;
 return {locationId:pos.location_id,playerAt:new Date(at).toISOString(),day};
}

export function isSofiaHomeApproachTrip(id,trip){
 const intent=trip?.sofia_home_approach;
 return id===citySofiaId&&intent?.locationId===trip.toId&&cityAllowsLocalConversationInitiative(trip.toId)&&
   Number.isSafeInteger(intent.day)&&Number.isFinite(Date.parse(intent.playerAt||""))&&(ordinaryOrigin(trip.fromId)||trip.fromId===showerRoom)&&trip.fromId!==trip.toId;
}

export function isSofiaAvailableAfterApproach(person,realMs){
 const arrival=person?.city_npc_home_arrival,at=Date.parse(arrival?.at||"");
 return Boolean(arrival?.intent==="sofia_home_approach"&&person?.private_zone_id===arrival.locationId&&
   realMs>=at&&realMs-at<180_000);
}

export const sofiaHomeApproachActivity=roomActivity;
