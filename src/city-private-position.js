// Server-only private room positions. No inferred visits, automatic entry,
// public movement journal or visibility outside a player's exact location.
import {getCityLocation,isNegotiatedCityRoom} from "./city-navigation.js";
import {normalizePublicLocation} from "./city-world-location.js";
export function isPrivateResidentRoom(id){
 const loc=getCityLocation(id);
 return Boolean(loc?.private&&loc.id!=="home"&&!isNegotiatedCityRoom(loc.id));
}
const validAt=(value,now)=>{
 const ms=typeof value==="string"?Date.parse(value):NaN;
 return Number.isFinite(ms)&&Number.isFinite(now)&&ms<=now&&ms>=0?new Date(ms).toISOString():null;
};
export function mergeResidentPrivatePosition(previous,update,at,{occupied=false}={}){
 const now=Date.parse(at);
 const priorAt=validAt(previous?.private_zone_at??previous?.last_background_update_at,now);
 const priorId=isPrivateResidentRoom(previous?.private_zone_id)&&priorAt&&!previous?.public_location_id&&!previous?.living_world_trip_id&&!previous?.living_world_vacation_id?previous.private_zone_id:null;
 if(!update||occupied||previous?.living_world_vacation_id)return {private_zone_id:priorId,private_zone_at:priorId?priorAt:null};
 const zone=isPrivateResidentRoom(update.private_zone_id)&&!normalizePublicLocation(update.public_location_id)&&!update.public_location_id?update.private_zone_id:null;
 // A model's omission or unknown report is not a confirmed new private visit.
 return {private_zone_id:zone,private_zone_at:zone?validAt(at,now):null};
}
export function readConfirmedPrivatePosition(person,now=new Date()){
 if(!isPrivateResidentRoom(person?.private_zone_id)||person.public_location_id||person.living_world_trip_id||person.living_world_vacation_id)return null;
 const at=validAt(person.private_zone_at??person.last_background_update_at,now.getTime());
 if(!at||now.getTime()-Date.parse(at)>7200000)return null;
 return {locationId:person.private_zone_id,observedAt:at};
}

// A routine fallback or an old observation can place a resident on the map.
// Neither confirms that they participated in a new encounter.
export function privateEncounterCheckpointUpdates(reports, positions, at, blocked = () => false) {
  const now = new Date(at);
  return Object.fromEntries(Object.entries(reports).map(([id, report]) => {
    const position = blocked(id) ? null : readConfirmedPrivatePosition(positions[id], now);
    const confirmedRoom = Date.parse(position?.observedAt) === now.getTime() && position.locationId === report.private_zone_id
      ? position.locationId : null;
    return [id, { private_zone_id: confirmedRoom }];
  }));
}
