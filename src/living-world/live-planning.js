// Living World: persistent planning from committed public city observations.
// Never infer attendance from a schedule or read private descriptions, dialogues,
// relationships or memories. This is the first operational planning phase,
// not a second authority over movement.
import {createDecisionState,applyWorldDecision} from "./decision-engine.js";
import {planResidentDay} from "./resident-planner.js";
import {projectWorldLocation,normalizePublicLocation,readResidentMovementAnchor,isHistoricalReplayPosition} from "../city-world-location.js";
import {readCityClock,cityClockPending} from "../city-clock.js";
import {getCityRoutine} from "../city-routines.js";
import {hasLegacyOwnHome,readHomeEgressAnchor} from "./resident-night-rest.js";

const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const safeAge=v=>/^\d{1,3}$/.test(String(v??"").trim())&&Number(v)>=18&&Number(v)<=120;
const validStatus=new Set(["ready","at_destination","idle","occupied","unknown_position","nonpublic_routine","route_unavailable","goal_expires_before_arrival","unavailable"]);
const empty=(mode)=>({version:1,mode});
const HOUR=3600000;
export function buildLivePlanningCheckpoint({worldId,world,roster,occupiedIds=[],cityMs,realMs,enabled=true}){
 if(!enabled)return empty("disabled");
 if(!key(worldId)||!world||!Array.isArray(roster)||roster.length>100||!Array.isArray(occupiedIds)||!time(cityMs)||!time(realMs))return empty("unavailable");
 if(cityClockPending(world))return empty("paused");
 try{
  const blocked=new Set(occupiedIds.map(String)),profiles=new Map(),residents=[],observed=new Map(),homeOrigins=new Set();
  for(const p of roster){
   const id=String(p?.id??"");
   if(!key(id)||id==="__player__"||profiles.has(id)||!safeAge(p.age)||String(p.name??"").trim().toLocaleLowerCase("ru-RU")==="макс")continue;
   const profile={id,name:p.name,age:p.age,citySchedule:p.citySchedule};
   profiles.set(id,profile);
   const routine=getCityRoutine(profile,new Date(cityMs));
   const nonpublic=routine?.locationId==="home";
   const position=blocked.has(id)||nonpublic||isHistoricalReplayPosition(world.per_character?.[id])?null:projectWorldLocation({world_state:world},id,new Date(realMs))||readResidentMovementAnchor(world,id,new Date(realMs));
   if(position)observed.set(id,position);
   const person=world.per_character?.[id],home=p.cityAddresses?.home;
   if(hasLegacyOwnHome(person,home)||readHomeEgressAnchor(person,home,realMs)||
      home?.unitId&&person?.living_world_home_rest?.unitId===home.unitId)homeOrigins.add(id);
   residents.push({id,locationId:position?.locationId??null,occupied:blocked.has(id)});
  }
  const state=createDecisionState({worldId,cityMs,playerId:"__player__",residents});
  const plans=[];
  for(const person of residents){
   const result=planResidentDay(state,person.id,profiles.get(person.id),cityMs);
   const status=result.status==="unknown_position"&&homeOrigins.has(person.id)?"nonpublic_routine":validStatus.has(result.status)?result.status:"unavailable";
   const entry={actorId:person.id,status};
   // Only store route suggestions that pass the existing decision reducer.
   // No call to the production movement API or write of fictional arrivals.
   if(status==="ready"){
    const proposal={...result.action,id:"check"+plans.length,worldId,actorId:person.id,revision:0};
    const verified=applyWorldDecision(state,proposal,cityMs);
    if(verified.ok&&proposal.type==="depart"&&normalizePublicLocation(proposal.destinationId)&&normalizePublicLocation(result.goal?.destinationId)){
     entry.fromId=person.locationId;entry.nextId=proposal.destinationId;entry.destinationId=result.goal.destinationId;
     entry.estimatedArrivalAt=result.estimatedArrivalAt;entry.observedAt=observed.get(person.id).observedAt;
    }else entry.status="route_unavailable";
   }
   plans.push(entry);
  }
  return {version:1,mode:"planning",worldId,sourceCheckpointAt:new Date(realMs).toISOString(),cityMs,clockRevision:readCityClock(world.city_clock)?.revision??null,
   residents:residents.length,observed:observed.size,planned:plans.filter(p=>p.status==="ready").length,
   atDestination:plans.filter(p=>p.status==="at_destination").length,plans};
 }catch{return empty("unavailable");}
}
export function readLivePlanningSummary(report,{worldId,lastSimulatedAt,cityClock,realMs,enabled=true}){
 if(!enabled)return null;
 if(!report||report.version!==1||report.mode!=="planning"||report.worldId!==worldId||!time(realMs)||
   report.clockRevision!==(readCityClock(cityClock)?.revision??null)||!time(report.cityMs))return null;
 const source=Date.parse(report.sourceCheckpointAt??""),current=Date.parse(lastSimulatedAt??"");
 if(!Number.isFinite(source)||source!==current||source>realMs||realMs-source>2*HOUR)return null;
 const {residents,observed,planned,atDestination}=report;
 if(![residents,observed,planned,atDestination].every(Number.isSafeInteger)||residents<0||residents>100||observed<0||observed>residents||planned<0||atDestination<0||planned+atDestination>observed)return null;
 return {sourceCheckpointAt:new Date(source).toISOString(),residents,observed,planned,atDestination};
}
