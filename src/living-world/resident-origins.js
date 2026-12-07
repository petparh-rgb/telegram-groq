// Explicit world-author initialization, not an inferred visit or event.
import {getCityRoutine} from "../city-routines.js";
import {getCityLocation} from "../city-navigation.js";
import {cityClockPending} from "../city-clock.js";
import {normalizePublicLocation} from "../city-world-location.js";
const ordinary=new Set(["center","residential","park","waterfront","cafe","office","mall","restaurant"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const adult=p=>/^\d{1,3}$/.test(String(p?.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120;
export function initializeResidentOrigins({worldId,world,roster,realMs,cityMs,enabled=false}={}){
 const no={changed:false,world,initialized:0};
 if(!enabled||!key(worldId)||!world||typeof world!=="object"||!Array.isArray(roster)||!roster.length||roster.length>100||
  !time(realMs)||!time(cityMs)||cityClockPending(world)||world.pending_incoming_call)return no;
 const old=world.living_world_resident_origins;
 // One initialization per world. Subsequent loss of an observation must not
 // cause another spawn or erase the history of the world.
 if(old!=null)return no;
 const current=world.per_character;
 if(!current||typeof current!=="object"||Array.isArray(current))return no;
 const journeys=world.living_world_execution?.journeys??{};
 if(typeof journeys!=="object"||Array.isArray(journeys)||Object.keys(journeys).length)return no;
 const seen=new Set(),people={...current},entries=[],preserved=[];
 const now=new Date(realMs).toISOString();
 for(const p of roster){
  const id=String(p?.id??"");
  if(!key(id)||!adult(p)||String(p.name??"").trim().toLocaleLowerCase("ru-RU")==="макс")continue;
  if(seen.has(id))return no;
  seen.add(id);
  const person=Object.hasOwn(current,id)?current[id]:{};
  if(!person||typeof person!=="object"||Array.isArray(person))return no;
  if(person.public_location_id||person.private_zone_id||person.shared_home_at||person.living_world_trip_id){
   preserved.push(id);continue;
  }
  const routine=getCityRoutine(p,new Date(cityMs));
  if(routine?.locationId==="home"){preserved.push(id);continue;}
  // Use only currently active, executor-supported public routines. For gym
  // shifts, the mall is the building-level entrance; otherwise a residential
  // district starting point is an explicit author assignment, not a visit.
  const goal=normalizePublicLocation(routine?.locationId);
  const locationId=ordinary.has(goal)?goal:goal==="gym"?"mall":"residential";
  const place=getCityLocation(locationId);
  if(!place||place.private)return no;
  people[id]={...person,location:place.name,public_location_id:locationId,public_location_at:now,
   public_movement:null,living_world_last_public_position:{locationId,observedAt:now}};
  entries.push({actorId:id,locationId,source:"author_initialization"});
 }
 if(!entries.length)return no;
 return {changed:true,initialized:entries.length,world:{...world,per_character:people,
  living_world_resident_origins:{version:1,worldId,initializedAt:now,cityMs,entries,preserved}}};
}

export function isResidentOriginPosition(world,worldId,actorId,position){
 const origin=world?.living_world_resident_origins;
 return Boolean(position&&origin?.version===1&&origin.worldId===worldId&&origin.initializedAt===position.observedAt&&Array.isArray(origin.entries)&&origin.entries.length<=100&&origin.entries.some(e=>e.actorId===actorId&&e.locationId===position.locationId&&e.source==="author_initialization"));
}
