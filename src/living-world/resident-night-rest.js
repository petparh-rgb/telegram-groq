import {isSharedHomeLocation,getCityLocation} from "../city-navigation.js";
import {isResidentOriginPosition} from "./resident-origins.js";

const M=60_000;
const finite=v=>Number.isSafeInteger(v)&&v>=0;
const date=v=>typeof v==="string"?Date.parse(v):NaN;
const validHome=home=>home&&typeof home.unitId==="string"&&/^[a-z0-9-]{1,48}$/u.test(home.unitId);

// The previous world simulator stored a bare "Дом" for ordinary residents
// without linking their registered apartment. Recover a private route origin
// from that exact state, not from schedules, prose, or a stale public visit.
export function hasLegacyOwnHome(person,home){
 return Boolean(validHome(home)&&home.locationId==="residential"&&/^flat-[a-f0-9]{12}$/u.test(home.unitId)&&
   /^(?:дом|дома)$/iu.test(String(person?.location??"").trim())&&
   !person.public_location_id&&!person.public_location_at&&!person.private_zone_id&&!person.shared_home_at&&
   !person.living_world_home_rest&&!person.living_world_home_egress&&!person.living_world_trip_id&&!person.living_world_vacation_id);
}

export function readLegacyOwnHomeExit(person,home,realMs){
 return hasLegacyOwnHome(person,home)&&finite(realMs)&&realMs<=8640000000000000
  ?{locationId:"residential",observedAt:new Date(realMs).toISOString()}:null;
}

export function readHomeEgressAnchor(person,home,realMs){
 const e=person?.living_world_home_egress;
 if(!e||!validHome(home)||e.unitId!==home.unitId||person.living_world_home_rest||e.entranceId!=="residential"||
    !Number.isFinite(date(e.leftAt))||date(e.leftAt)>realMs||realMs-date(e.leftAt)>12*60*M)return null;
 return {locationId:e.entranceId,observedAt:e.leftAt};
}

// Home rest is a private state transition, not an NPC teleport or a new map
// room. At a shared home require its existing observation; elsewhere require a
// committed arrival or public anchor in the residential district, not a seed.
export function advanceResidentHomeRest({person,home,world,worldId,actorId,routine,realMs,cityMs,requireSharedHouseEntry=false,requireBedroom=false}={}){
 if(!person||!validHome(home)||!finite(realMs)||!finite(cityMs)||person.living_world_trip_id||person.living_world_vacation_id)return person;
 const rest=person.living_world_home_rest;
 const homeTime=routine?.plannedHomeRest===true&&routine.homeUnitId===home.unitId;
 if(rest){
  if(rest.unitId===home.unitId&&homeTime&&(!requireBedroom||person.private_zone_id==="homebedroom"))return person;
  const {living_world_home_rest,...awake}=person;
  if(isSharedHomeLocation(person.private_zone_id)||person.shared_home_at)return {...awake,current_activity:"Просыпается"};
  return {...awake,public_location_id:null,public_location_at:null,public_movement:null,
   current_activity:"Собирается выйти из дома",living_world_home_egress:rest.unitId===home.unitId?
     {unitId:home.unitId,entranceId:"residential",leftAt:new Date(realMs).toISOString()}:null};
 }
 if(!homeTime||requireBedroom&&person.private_zone_id!=="homebedroom")return person;
 const shared=home.unitId==="home"&&(
   isSharedHomeLocation(person.private_zone_id)&&date(person.private_zone_at)<=realMs&&realMs-date(person.private_zone_at)<=120*M||
   date(person.shared_home_at)<=realMs&&realMs-date(person.shared_home_at)<=120*M);
 const loc=getCityLocation(person.public_location_id),at=date(person.public_location_at);
 const entrance=(loc?.id==="residential"||loc?.parent==="residential")&&Number.isFinite(at)&&at<=realMs&&
   (realMs-at<=45*M||person.living_world_last_public_position?.locationId===loc.id&&person.living_world_last_public_position?.observedAt===person.public_location_at)&&
   !person.private_zone_id&&!person.shared_home_at&&!isResidentOriginPosition(world,worldId,actorId,{locationId:loc.id,observedAt:person.public_location_at});
 const ownEgress=readHomeEgressAnchor(person,home,realMs);
 if(!shared&&(requireSharedHouseEntry||!entrance&&!ownEgress&&!hasLegacyOwnHome(person,home)))return person;
 return {...person,location:"Дома",current_activity:"Спит дома",living_world_home_egress:null,
  public_location_id:null,public_location_at:null,public_movement:null,
  living_world_home_rest:{unitId:home.unitId,sinceCityMs:cityMs,at:new Date(realMs).toISOString()}};
}
