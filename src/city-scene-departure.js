// A proposed exit is not an executed departure or a character utterance.
// Do not alter the active roster, memory, or coordinates while projecting it.
import {createHash} from "node:crypto";
import {eligibleSceneTravelStory} from "./city-scene-travel.js";
import {getCityZoneRoutine} from "./city-routines.js";
import {projectWorldLocation,isPublicMovementLocation} from "./city-world-location.js";
import {cityClockPending} from "./city-clock.js";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const score=key=>createHash("sha256").update(key).digest().readUInt32BE(0)/4294967296;
export const SCENE_DEPARTURE_SLOT_MS=30*60000;
export const SCENE_DEPARTURE_REASONS=Object.freeze(["schedule","rest","personal"]);
export function chooseSceneDepartureOffer({story,chatId,worldId,activeId,storyState,currentId,world,roster,realMs,cityMs,blocked=false}={}){
 if(!eligibleSceneTravelStory({story,chatId,worldId,activeId,storyState,currentId,blocked})||
 !isPublicMovementLocation(currentId)||!world||cityClockPending(world)||world.pending_incoming_call||
 !Number.isSafeInteger(realMs)||realMs<0||!Number.isSafeInteger(cityMs)||
 !Number.isFinite(new Date(realMs).getTime())||!Number.isFinite(new Date(cityMs).getTime())||
 !Array.isArray(roster)||roster.length>100)return null;
 const members=storyState.occupiedIds;
 // Never propose the last remaining interlocutor's removal.
 if(!Array.isArray(members)||members.length<2||members.length>10||new Set(members).size!==members.length||!members.every(id=>uuid.test(id)))return null;
 const now=new Date(realMs),cityNow=new Date(cityMs),slot=Math.floor(realMs/SCENE_DEPARTURE_SLOT_MS);
 const people=new Map(roster.filter(p=>uuid.test(String(p?.id||""))&&/^\d{1,3}$/.test(String(p.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120&&!["макс","max"].includes(String(p.name??"").trim().toLocaleLowerCase("ru-RU"))).map(p=>[String(p.id),p]));
 if(!members.every(id=>{
  const p=world.per_character?.[id];
  return people.has(id)&&p&&!p.private_zone_id&&!p.shared_home_at&&!p.living_world_trip_id&&!world.living_world_execution?.journeys?.[id]&&projectWorldLocation({world_state:world},id,now)?.locationId===currentId;
 }))return null;
 const options=[];
 for(const id of members){
  const person=people.get(id),routine=getCityZoneRoutine(person,cityNow);
  const mood=String(world.per_character[id].current_mood||"").toLocaleLowerCase("ru-RU");
  const due=routine?.locationId&&routine.locationId!==currentId&&routine.parentLocationId!==currentId;
  let reason=null;
  if(due&&["Рабочие дела","Работа в зале","Тренировка","Дома по расписанию","Рабочая смена","Работа"].includes(routine.activity))reason="schedule";
  else if(/устал|измотан|хочет отдохнуть/.test(mood))reason="rest";
  else if(due&&routine.activity==="Личные дела")reason="personal";
  if(!reason)continue;
  const chance=reason==="schedule"?.85:reason==="rest"?.65:.45;
  const draw=score([worldId,activeId,currentId,slot,id,reason].join("|"));
  if(draw<chance)options.push({characterId:id,reason,priority:draw/chance});
 }
 options.sort((a,b)=>a.priority-b.priority||a.characterId.localeCompare(b.characterId));
 return options.length?{characterId:options[0].characterId,reason:options[0].reason,storyId:String(activeId),locationId:currentId,offerId:String(slot)}:null;
}
