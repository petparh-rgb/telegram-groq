// First production executor: ordinary public routine movement only.
// Single atomic world-state write by the existing locked background tick.
import {createDecisionState,applyWorldDecision} from "./decision-engine.js";
import {planResidentDay} from "./resident-planner.js";
import {getCityRoutine,getCityZoneRoutine} from "../city-routines.js";
import {getCityLocation} from "../city-navigation.js";
import {readResidentMovementAnchor,updatePublicMovement,isPublicMovementLocation} from "../city-world-location.js";
import {cityClockPending,readCityClock} from "../city-clock.js";
const ordinary=new Set(["center","residential","park","waterfront","cafe","office","mall","restaurant"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const age=v=>/^\d{1,3}$/.test(String(v??"").trim())&&Number(v)>=18&&Number(v)<=120;
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const MAX_PENDING=6,MAX_JOURNAL=128,MAX_REAL_TRIP=45*60000;
const initial=()=>({version:1,revision:0,departures:0,arrivals:0,cancellations:0,lastDispatchCheckpoint:null,journeys:{},journal:[]});
function validExecution(e){
 return e?.version===1&&[e.revision,e.departures,e.arrivals,e.cancellations].every(n=>Number.isSafeInteger(n)&&n>=0)&&
 e.journeys&&typeof e.journeys==="object"&&!Array.isArray(e.journeys)&&Object.keys(e.journeys).length<=MAX_PENDING&&
 Array.isArray(e.journal)&&e.journal.length<=MAX_JOURNAL;
}
export function advanceLivePublicMovement({worldId,world,roster,cityMs,realMs,lastSimulatedAt,allowDepart=true,enabled=true,expandedZones=false}){
 const no={changed:false,world,departures:0,arrivals:0,cancellations:0};
 if(!enabled||!key(worldId)||!world||!Array.isArray(roster)||roster.length>100||!time(cityMs)||!time(realMs)||cityClockPending(world)||world.pending_incoming_call)return no;
 const allowed=id=>expandedZones?isPublicMovementLocation(id):ordinary.has(id);
 const routineFor=expandedZones?getCityZoneRoutine:getCityRoutine;
 const checkpoint=Date.parse(lastSimulatedAt||"");
 if(!Number.isFinite(checkpoint)||checkpoint>realMs)return no;
 const checkpointIso=new Date(checkpoint).toISOString(),clockRevision=readCityClock(world.city_clock)?.revision??null;
 const old=world.living_world_execution??initial();
 if(!validExecution(old)||old.revision>Number.MAX_SAFE_INTEGER-20)return no;
 const e={...old,journeys:{...old.journeys},journal:[...old.journal]};
 const people={...(world.per_character||{})},profiles=new Map();
 for(const p of roster){
  const id=String(p?.id??"");
  if(key(id)&&id!=="__player__"&&age(p.age)&&String(p.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс")profiles.set(id,{id,name:p.name,age:p.age,citySchedule:p.citySchedule});
 }
 const nowIso=new Date(realMs).toISOString(),delta={departures:0,arrivals:0,cancellations:0};
 function record(actorId,type,details){
  const rev=++e.revision;
  const event={id:"lw-"+rev,worldId,actorId,type,cityMs,recordedAt:nowIso,revision:rev,knownBy:[actorId],...details};
  e.journal=[...e.journal,event].slice(-MAX_JOURNAL);
  const field=type==="depart"?"departures":type==="arrive"?"arrivals":"cancellations";
  e[field]++;delta[field]++;
 }
 function cancel(id,trip,person,reason){
  delete e.journeys[id];
  if(person?.living_world_trip_id===trip?.id){
   const {living_world_trip_id,...rest}=person;
   people[id]=person.public_location_id?rest:{...rest,location:"Местоположение не подтверждено",current_activity:"Местоположение не подтверждено",public_location_id:null,public_location_at:null,public_movement:null};
  }
  record(id,"cancel_journey",{reason});
 }
 // Finish or cancel outstanding trips before scheduling another batch.
 // Never infer an arrival if an authoritative legacy checkpoint intervened.
 const pending=Object.entries(e.journeys);
 for(const [id,trip] of pending){
  const p=people[id],profile=profiles.get(id);
  const routine=profile&&routineFor(profile,new Date(cityMs));
  const valid=key(id)&&key(trip?.id)&&allowed(trip.fromId)&&allowed(trip.toId)&&time(trip.departCityMs)&&time(trip.departRealMs)&&
    trip.legacyCheckpoint===checkpointIso&&trip.clockRevision===clockRevision&&realMs>=trip.departRealMs&&realMs-trip.departRealMs<=MAX_REAL_TRIP&&
    p?.living_world_trip_id===trip.id&&!p.public_location_id&&!p.private_zone_id&&!p.shared_home_at&&profile&&allowed(routine?.locationId);
  if(!valid){cancel(id,trip,p,"context_changed");continue;}
  if(cityMs<trip.departCityMs+5*60000||realMs<=trip.departRealMs)continue;
  const s=createDecisionState({worldId,cityMs:trip.departCityMs,playerId:"__player__",residents:[{id,locationId:trip.fromId}]});
  const departed=applyWorldDecision(s,{id:"depart",worldId,actorId:id,revision:0,type:"depart",destinationId:trip.toId},trip.departCityMs);
  const arrived=departed.ok&&applyWorldDecision(departed.state,{id:"arrive",worldId,actorId:id,revision:1,type:"arrive",destinationId:trip.toId},cityMs);
  if(!arrived?.ok){cancel(id,trip,p,"route_unavailable");continue;}
  const {living_world_trip_id,...rest}=p,location=getCityLocation(trip.toId);
  people[id]={...rest,location:location.name,current_activity:"Прибытие: "+location.name,public_location_id:trip.toId,public_location_at:nowIso,
   living_world_last_public_position:{locationId:trip.toId,observedAt:nowIso},
   public_movement:updatePublicMovement({public_location_id:trip.fromId,public_location_at:trip.observedAt},trip.toId,nowIso,true)};
  delete e.journeys[id];record(id,"arrive",{tripId:trip.id,locationId:trip.toId});
 }
 if(!pending.length&&allowDepart){
  const candidates=[];
  for(const [id,profile] of profiles){
   const observed=readResidentMovementAnchor(world,id,new Date(realMs));
   if(!allowed(observed?.locationId)||people[id]?.living_world_trip_id)continue;
   const routine=routineFor(profile,new Date(cityMs));
   if(!allowed(routine?.locationId))continue;
   const s=createDecisionState({worldId,cityMs,playerId:"__player__",residents:[{id,locationId:observed.locationId}]});
   const plan=planResidentDay(s,id,profile,cityMs,{routine:routineFor});
   if(plan.status!=="ready"||plan.action?.type!=="depart"||!plan.route?.every(allowed))continue;
   const moved=applyWorldDecision(s,{...plan.action,id:"depart",worldId,actorId:id,revision:0},cityMs);
   if(moved.ok)candidates.push({id,observed,moved,priority:Date.parse(people[id]?.living_world_last_move_at||"")||0});
  }
  candidates.sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id));
  for(const {id,observed,moved} of candidates.slice(0,MAX_PENDING)){
   const tripId="lw-"+(e.revision+1),toId=moved.event.toId;
   e.journeys[id]={id:tripId,fromId:observed.locationId,toId,observedAt:observed.observedAt,departCityMs:cityMs,departRealMs:realMs,legacyCheckpoint:checkpointIso,clockRevision};
   people[id]={...people[id],location:"В пути",current_activity:"В пути",public_location_id:null,public_location_at:null,public_movement:null,living_world_trip_id:tripId,living_world_last_move_at:nowIso,living_world_last_public_position:{locationId:observed.locationId,observedAt:observed.observedAt}};
   record(id,"depart",{tripId,fromId:observed.locationId,toId});
  }
  if(delta.departures)e.lastDispatchCheckpoint=checkpointIso;
 }
 if(!Object.values(delta).some(Boolean))return no;
 e.lastCommittedAt=nowIso;
 return {changed:true,world:{...world,per_character:people,living_world_execution:e},...delta};
}
export function isLiveResidentInTransit(world,id){
 const trip=world?.living_world_execution?.journeys?.[String(id)];
 const person=world?.per_character?.[String(id)];
 return Boolean(key(trip?.id)&&person?.living_world_trip_id===trip.id&&!person.public_location_id);
}
export function readLiveExecutionSummary(world){
 const e=world?.living_world_execution;
 if(!validExecution(e))return null;
 return {departures:e.departures,arrivals:e.arrivals,cancellations:e.cancellations,inTransit:Object.keys(e.journeys).filter(id=>isLiveResidentInTransit(world,id)).length,lastCommittedAt:e.lastCommittedAt??null};
}
