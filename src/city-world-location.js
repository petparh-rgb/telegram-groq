import { CITY_LOCATIONS, getCityLocation } from "./city-navigation.js";
// Only explicitly public locations. Never infer a place from private prose.
// "home" is Max's home, not a public location for other characters.
export const PUBLIC_CITY_LOCATIONS=Object.freeze(CITY_LOCATIONS.filter(l=>l.id!=="home"&&!l.private));
export function normalizePublicLocation(value){
  return typeof value==="string"&&value!=="home"&&getCityLocation(value)&&!getCityLocation(value).private?value:null;
}
// A simulator may return the exact map label instead of its identifier.
export function readExplicitPublicLocation(value) {
  const name = typeof value === "string" ? value.trim().toLocaleLowerCase("ru-RU") : "";
  if (!name) return null;
  const matches = PUBLIC_CITY_LOCATIONS.filter(location => location.id !== "clubrestroom" &&
    location.name.toLocaleLowerCase("ru-RU") === name);
  return matches.length === 1 ? matches[0].id : null;
}
// The club restroom is treated as a restricted meeting area even though
// the navigation graph labels its common passage public. Do not autonomously
// route residents through it or disclose its occupancy in movement logs.
export function isPublicMovementLocation(id){
 return Boolean(normalizePublicLocation(id)&&id!=="clubrestroom");
}
// An explicit private/home/travel marker cannot coexist with confirmed public presence.
export function hasNonpublicPositionMarker(person){
 return Boolean(person?.living_world_home_rest||person?.living_world_home_egress||person?.private_zone_id||person?.shared_home_at||person?.living_world_trip_id||person?.living_world_vacation_id);
}
export function isHistoricalReplayPosition(person){
 return Boolean(person?.public_location_at&&person.living_world_historical_public_at===person.public_location_at);
}
export function isLiveResidentInTransit(world,id){
 const trip=world?.living_world_execution?.journeys?.[String(id)];
 const person=world?.per_character?.[String(id)];
 return Boolean(typeof trip?.id==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(trip.id)&&person?.living_world_trip_id===trip.id&&!person.public_location_id&&!person.private_zone_id&&!person.shared_home_at);
}
export function projectWorldLocation(state,characterId,now=new Date(),unavailable=false){
  if(unavailable)return null;
  const person=state?.world_state?.per_character?.[String(characterId)];
  if(hasNonpublicPositionMarker(person)||isHistoricalReplayPosition(person))return null;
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

// Durable historical anchor. This is not a fresh observation or proof of
// attendance. Do not copy private locations or fabricate an observation time.
function validPublicPoint(id,at,now){
 const locationId=normalizePublicLocation(id),ms=Date.parse(at||""),real=now.getTime();
 return locationId&&Number.isFinite(ms)&&Number.isFinite(real)&&ms<=real?{locationId,observedAt:new Date(ms).toISOString()}:null;
}
export function readLastKnownPublicPosition(person,now=new Date()){
 const current=validPublicPoint(person?.public_location_id,person?.public_location_at,now);
 const old=validPublicPoint(person?.living_world_last_public_position?.locationId,person?.living_world_last_public_position?.observedAt,now);
 return current&&(!old||Date.parse(current.observedAt)>=Date.parse(old.observedAt))?current:old;
}
export function mergeResidentPublicPosition(previous,update,at,{occupied=false}={}){
 const now=new Date(at),previousPoint=readLastKnownPublicPosition(previous,now);
 const current=validPublicPoint(previous?.public_location_id,previous?.public_location_at,now);
 // Omission means no update. Explicit "unchanged" is accepted only when
 // there is no contradictory new location and an existing public anchor.
 const unchanged=!update||occupied||(update.position_unchanged===true&&
  !update.public_location_id&&!update.private_zone_id&&current&&
  !/^(?:дома?|home)$/iu.test(String(update.location||"").trim()));
 const next=unchanged?current:validPublicPoint(update.public_location_id,at,now);
 const historical=next||previousPoint;
 return {
  public_location_id:next?.locationId??null,
  public_location_at:next?.observedAt??null,
  ...(isHistoricalReplayPosition(previous)?{living_world_historical_public_at:unchanged?previous.living_world_historical_public_at:null}:{}),
  public_movement:updatePublicMovement(previous,next?.locationId,at,!unchanged),
  ...(historical?{living_world_last_public_position:historical}:{}),
 };
}
// A durable committed anchor can drive a simulation route after observation
// expiry, but only while it still matches the saved public position. Never
// resume from a historical-only point after a private or unknown transition.
export function readResidentMovementAnchor(world,actorId,now=new Date()){
 const person=world?.per_character?.[String(actorId)];
 if(!person||hasNonpublicPositionMarker(person))return null;
 const fresh=projectWorldLocation({world_state:world},actorId,now);
 if(fresh)return fresh;
 const point=validPublicPoint(person.public_location_id,person.public_location_at,now);
 const durable=person.living_world_last_public_position;
 if(!point||!durable||point.locationId!==durable.locationId||point.observedAt!==durable.observedAt)return null;
 return point;
}

// Migrate existing residents without changing their actual location or time.
// The initial placement ledger can restore a historical point only, never
// recreate a current position after a later unknown/private transition.
export function backfillResidentPublicAnchors({worldId,world,roster,realMs}={}){
 const no={changed:false,world,count:0};
 if(typeof worldId!=="string"||!world?.per_character||!Array.isArray(roster)||roster.length>100||
   !Number.isSafeInteger(realMs)||realMs<0||realMs>8640000000000000)return no;
 const now=new Date(realMs),people={...world.per_character};
 const origin=world.living_world_resident_origins;
 const entries=origin?.version===1&&origin.worldId===worldId&&Array.isArray(origin.entries)&&origin.entries.length<=100?origin.entries:[];
 let count=0;
 for(const profile of roster){
  const id=String(profile?.id??"");
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(id)||["__proto__","constructor","prototype","__player__"].includes(id)||
   !/^\d{1,3}$/.test(String(profile?.age??"").trim())||Number(profile.age)<18||Number(profile.age)>120||
   String(profile.name??"").trim().toLocaleLowerCase("ru-RU")==="макс"||!Object.hasOwn(people,id))continue;
  const person=people[id];
  if(!person||typeof person!=="object"||Array.isArray(person))continue;
  const saved=readLastKnownPublicPosition(person,now);
  const entry=entries.find(e=>e?.actorId===id&&e.source==="author_initialization");
  const original=validPublicPoint(entry?.locationId,origin?.initializedAt,now);
  const point=saved&&(!original||Date.parse(saved.observedAt)>=Date.parse(original.observedAt))?saved:original;
  if(!point||person.living_world_last_public_position?.locationId===point.locationId&&person.living_world_last_public_position?.observedAt===point.observedAt)continue;
  people[id]={...person,living_world_last_public_position:point};count++;
 }
 return count?{changed:true,world:{...world,per_character:people},count}:no;
}
