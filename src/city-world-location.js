import { CITY_LOCATIONS, getCityLocation } from "./city-navigation.js";
// Only explicitly public locations. Never infer a place from private prose.
// "home" is Max's home, not a public location for other characters.
export const PUBLIC_CITY_LOCATIONS=Object.freeze(CITY_LOCATIONS.filter(l=>l.id!=="home"&&!l.private));
export function normalizePublicLocation(value){
  return typeof value==="string"&&value!=="home"&&getCityLocation(value)&&!getCityLocation(value).private?value:null;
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

// A route is a graph possibility only; never record intermediate locations
// as visited or create a memory based on a computed path.
export function findPublicCityRoute(from,to){
  if(!normalizePublicLocation(from)||!normalizePublicLocation(to))return [];
  const queue=[[from]],seen=new Set([from]);
  while(queue.length){
    const path=queue.shift(),last=path[path.length-1];
    if(last===to)return path;
    for(const id of getCityLocation(last).links){
      if(!normalizePublicLocation(id)||seen.has(id))continue;
      seen.add(id);queue.push([...path,id]);
    }
  }
  return [];
}
const movementWindow=4*3600000;
export function sanitizePublicMovement(value,now=new Date()){
  if(!value||value.fromId===value.toId)return null;
  const path=findPublicCityRoute(value.fromId,value.toId);
  const from=Date.parse(value.fromAt||""),to=Date.parse(value.toAt||""),time=now.getTime();
  if(path.length<2||!Number.isFinite(from)||!Number.isFinite(to)||!Number.isFinite(time)||from>=to||to>time||to-from>movementWindow||time-to>movementWindow)return null;
  return {fromId:path[0],toId:path[path.length-1],fromAt:new Date(from).toISOString(),toAt:new Date(to).toISOString(),possibleRoute:path};
}
export function updatePublicMovement(previous,nextId,at,updated){
  const now=new Date(at),id=normalizePublicLocation(nextId);
  if(!updated)return sanitizePublicMovement(previous?.public_movement,now);
  if(!id)return null;
  const fromId=normalizePublicLocation(previous?.public_location_id);
  if(fromId&&fromId!==id){
    return sanitizePublicMovement({fromId,toId:id,fromAt:previous.public_location_at,toAt:at},now);
  }
  const old=sanitizePublicMovement(previous?.public_movement,now);
  return old?.toId===id?old:null;
}
export function projectPublicMovement(state,characterId,now=new Date(),unavailable=false){
  const current=projectWorldLocation(state,characterId,now,unavailable);
  if(!current)return null;
  const movement=sanitizePublicMovement(state?.world_state?.per_character?.[String(characterId)]?.public_movement,now);
  return movement?.toId===current.locationId&&Date.parse(movement.toAt)<=Date.parse(current.observedAt)?movement:null;
}
