import {citySofiaId} from "./city-sofia-wardrobe.js";
import {createHash} from "node:crypto";
import {chooseCityInitiative,cityAllowsLocalConversationInitiative,hasCityInitiativePresence,canResidentStartCityConversation} from "./city-initiative.js";
import {getCityLocation,isStripClubArea} from "./city-navigation.js";
import {isPublicMovementLocation,projectPublicMovement,projectWorldLocation} from "./city-world-location.js";
import {readConfirmedPrivatePosition} from "./city-private-position.js";
import {cityTimeAt} from "./city-clock.js";
import {isPlayerMeetingArrival} from "./city-player-invitations.js";

const at=v=>typeof v==="string"?Date.parse(v):NaN;
export const cityOpeningRoom=id=>cityAllowsLocalConversationInitiative(id)||(isPublicMovementLocation(id)&&!isStripClubArea(id));
const neutral=[
 "Привет, Макс. Не спешишь?",
 "О, Макс! У тебя есть минутка?",
 "Привет! Можно с тобой немного поговорить?",
];
const homeWarm=[
 "Макс, хорошо, что ты здесь. Побудешь со мной немного?",
 "Макс, есть минутка? Хочу с тобой поговорить.",
 "Макс, я тебя заметила. Подойдёшь?",
];
const house=[
 "Макс, можно тебя на минуту?",
 "Как хорошо, что ты здесь. Есть время поговорить?",
 "Привет, Макс. Уделишь минутку?",
];

export function pickArrivalOpening({worldId,world,position,locationId,visitors,relations,now,visibleSince=0,blocked=false}={}){
 const real=now?.getTime(),entered=at(position?.updated_at);
 if(blocked||String(position?.world_id)!==worldId||position?.location_id!==locationId||!cityOpeningRoom(locationId)||
   !Number.isFinite(entered)||!Number.isSafeInteger(real)||!Number.isSafeInteger(visibleSince)||visibleSince>real||entered>=real||
   !world||!Array.isArray(visitors)||!Array.isArray(relations))return null;
 const home=cityAllowsLocalConversationInitiative(locationId);
 const possibilities=[];
 for(const visitor of visitors){
  if(!hasCityInitiativePresence(visitor,locationId)||visitor.initiativeEligible!==true)continue;
  const actor=visitor.characterId,p=world.per_character?.[actor];
  const confirmed=home?readConfirmedPrivatePosition(p,now):projectWorldLocation({world_state:world},actor,now);
  const arrivalEvidence=home?p?.city_npc_home_arrival:projectPublicMovement({world_state:world},actor,now);
  const arrival=at(home?(arrivalEvidence?.locationId===locationId?arrivalEvidence.at:null):arrivalEvidence?.toAt);
  if(!confirmed||confirmed.locationId!==locationId||!Number.isFinite(arrival)||arrival-entered<30000||
     arrival<visibleSince||arrival>at(confirmed.observedAt)||real-arrival>180000||
     (!home&&(!isPublicMovementLocation(arrivalEvidence?.fromId)||arrivalEvidence?.toId!==locationId)))continue;
  if(!home&&isPlayerMeetingArrival(world,actor,locationId,
    cityTimeAt(world.city_clock,real).getTime(),cityTimeAt(world.city_clock,arrival).getTime()))continue;
  const deliberate=home&&actor===citySofiaId&&arrivalEvidence?.intent==="sofia_home_approach";
  if(deliberate&&at(arrivalEvidence.playerAt)!==entered)continue;
  const initiated=deliberate
    ?canResidentStartCityConversation(relations.find(r=>r.character_id===actor),p?.current_mood)
    :chooseCityInitiative({worldId,locationId,visitors:[visitor],relations,moods:world.per_character,now:new Date(arrival)});
  if(initiated)possibilities.push({actor,arrival,visitor,deliberate});
 }
 possibilities.sort((a,b)=>a.arrival-b.arrival||a.actor.localeCompare(b.actor));
 const p=possibilities[0];if(!p)return null;
 const eventKey=createHash("sha256").update(JSON.stringify([worldId,locationId,p.actor,p.arrival])).digest("hex");
 const lines=p.deliberate?["Макс, я к тебе. Побудешь со мной немного?","Макс, есть минутка? Хотела с тобой поговорить."]:home?(String(p.visitor.name).trim().toLocaleLowerCase("ru-RU")==="софия"?homeWarm:house):neutral;
 return {characterId:p.actor,visitor:p.visitor,eventKey,opening:lines[parseInt(eventKey.slice(0,2),16)%lines.length],location:getCityLocation(locationId)};
}
