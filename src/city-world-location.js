import { CITY_LOCATIONS, getCityLocation } from "./city-navigation.js";
// Only explicitly public locations. Never infer a place from private prose.
// "home" is Max's home, not a public location for other characters.
export const PUBLIC_CITY_LOCATIONS=Object.freeze(CITY_LOCATIONS.filter(l=>l.id!=="home"));
export function normalizePublicLocation(value){
  return typeof value==="string"&&value!=="home"&&getCityLocation(value)?value:null;
}
export function projectWorldLocation(state,characterId,now=new Date(),unavailable=false){
  if(unavailable)return null;
  const person=state?.world_state?.per_character?.[String(characterId)];
  const id=normalizePublicLocation(person?.public_location_id);
  const at=Date.parse(person?.public_location_at||"");
  const elapsed=now.getTime()-at;
  if(!id||!Number.isFinite(elapsed)||elapsed<0||elapsed>2*3600000)return null;
  return {locationId:id,observedAt:new Date(at).toISOString()};
}
export function sanitizeWorldLocation(value,now=new Date()){
  if(!value)return null;
  return projectWorldLocation({world_state:{per_character:{person:{public_location_id:value.locationId,public_location_at:value.observedAt}}}},"person",now);
}
