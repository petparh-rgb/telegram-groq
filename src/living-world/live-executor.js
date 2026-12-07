// First production executor: ordinary public routine movement only.
// Single atomic world-state write by the existing locked background tick.
import {createDecisionState,applyWorldDecision} from "./decision-engine.js";
import {planResidentDay} from "./resident-planner.js";
import {readAssetRegistry,planOwnedCarRoute,recordConfirmedCarTrip} from "./property-assets.js";
import {recordLeisureArrival} from "./resident-leisure-habits.js";
import {applyNeedsRoutine} from "./needs-routine.js";
import {readLifePlanHints} from "./resident-life-plans.js";
import {applyLifePlanRoutine} from "./life-plan-routine.js";
import {readInitiativeChoices,applyInitiativeRoutine} from "./resident-initiative.js";
import {cityEntryAllowed,applyCityConditionsRoutine} from "./city-conditions.js";
import {readPublicGroupPlans,groupPlanId} from "../city-group-plans.js";
import {getCityRoutine,getCityZoneRoutine,registeredRoutine} from "../city-routines.js";
import {getCityLocation} from "../city-navigation.js";
import {readResidentMovementAnchor,updatePublicMovement,isPublicMovementLocation} from "../city-world-location.js";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {readPrivateExitOrigin,findPrivateExitPath,validPrivateExitPath} from "./private-egress.js";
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
export function advanceLivePublicMovement({worldId,world,roster,cityMs,realMs,lastSimulatedAt,allowDepart=true,enabled=true,expandedZones=false,privateEgress=false,allowedActorIds=null,participationStoryId=null,cityConditionsEnabled=process.env.LIVING_WORLD_CITY_CONDITIONS_ENABLED==="true",vehicleEnabled=process.env.LIVING_WORLD_OWNED_VEHICLES_ENABLED==="true"}){
 const no={changed:false,world,departures:0,arrivals:0,cancellations:0};
 if(!enabled||!key(worldId)||!world||!Array.isArray(roster)||roster.length>100||!time(cityMs)||!time(realMs)||cityClockPending(world)||world.pending_incoming_call)return no;
 // Scoped ticks must neither cancel nor advance another actor's trip.
 if(allowedActorIds!==null&&(!Array.isArray(allowedActorIds)||allowedActorIds.length>100||allowedActorIds.some(id=>!key(id))||new Set(allowedActorIds).size!==allowedActorIds.length))return no;
 const scope=allowedActorIds===null?null:new Set(allowedActorIds);
 const actorAllowed=id=>scope===null||scope.has(id);
 if(scope&&!scope.size)return no;
 if(participationStoryId!==null&&(!key(participationStoryId)||scope===null))return no;
 const allowed=id=>expandedZones?isPublicMovementLocation(id):ordinary.has(id);
 const routineFor=expandedZones?getCityZoneRoutine:getCityRoutine;
 const entryAllowed=(id,at)=>!cityConditionsEnabled||cityEntryAllowed(worldId,id,at);
 const checkpoint=Date.parse(lastSimulatedAt||"");
 if(!Number.isFinite(checkpoint)||checkpoint>realMs)return no;
 const checkpointIso=new Date(checkpoint).toISOString(),clockRevision=readCityClock(world.city_clock)?.revision??null;
 const old=world.living_world_execution??initial();
 if(!validExecution(old)||old.revision>Number.MAX_SAFE_INTEGER-20)return no;
 const e={...old,journeys:{...old.journeys},journal:[...old.journal]};
 let commerce=world.living_world_city_inventory;
 const people={...(world.per_character||{})},profiles=new Map();
 for(const p of roster){
  const id=String(p?.id??"");
  if(key(id)&&id!=="__player__"&&age(p.age)&&!["макс","max"].includes(String(p.name??"").trim().toLocaleLowerCase("ru-RU")))profiles.set(id,{id,name:p.name,age:p.age,citySchedule:p.citySchedule});
 }
 // Only committed, schedule-validated public agreements can override optional
 // routine movement. This is a route objective, not attendance.
 const agreements=readPublicGroupPlans(world.public_group_plans,roster,new Date(cityMs));
 const lifeHints=new Map(readLifePlanHints({previous:world.living_world_resident_life_plans,characters:roster,worldId,cityMs}).map(h=>[h.actor_id,h]));
 const initiatives=readInitiativeChoices(world.living_world_resident_initiative,worldId,cityMs);
 const meetingFor=(id,at)=>agreements.find(p=>p.participant_ids.includes(id)&&Date.parse(p.starts_at)<=at&&at<Date.parse(p.ends_at));
 const meetingRoutine=(profile,at)=>{
  const routine=routineFor(profile,new Date(at));
  if(routine?.locationId&&routine.activity!=="Свободное время")return routine;
  const meeting=meetingFor(profile.id,at);
  if(meeting&&allowed(meeting.location_id))return {locationId:meeting.location_id,activity:"Совместная встреча",meetingId:groupPlanId(meeting)};
  const adapted=applyNeedsRoutine(routine,{needs:world.living_world_resident_needs?.[profile.id],habits:people[profile.id]?.living_world_leisure_habits,cityMs:at});
  const available=allowed(adapted?.locationId)?adapted:routine;
  const planned=applyLifePlanRoutine(available,{hint:lifeHints.get(profile.id),cityMs:at,registered:Boolean(registeredRoutine(profile,new Date(at)))});
  const eligible=allowed(planned?.locationId)?planned:available;
  const chosen=applyInitiativeRoutine(eligible,{choice:initiatives.get(profile.id),cityMs:at,registered:Boolean(registeredRoutine(profile,new Date(at)))});
  const selected=allowed(chosen?.locationId)?chosen:eligible;
  const conditioned=cityConditionsEnabled?applyCityConditionsRoutine(selected,{worldId,actorId:profile.id,cityMs:at,registered:Boolean(registeredRoutine(profile,new Date(at)))}):selected;
  return allowed(conditioned?.locationId)?conditioned:selected;
 };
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
   people[id]=person.public_location_id||person.private_zone_id||person.shared_home_at?rest:{...rest,location:"Местоположение не подтверждено",current_activity:"Местоположение не подтверждено",public_location_id:null,public_location_at:null,public_movement:null};
  }
  record(id,"cancel_journey",{reason});
 }
 // Finish or cancel outstanding trips before scheduling another batch.
 // Never infer an arrival if an authoritative legacy checkpoint intervened.
 const pending=Object.entries(e.journeys);
 for(const [id,trip] of pending){
  if(!actorAllowed(id))continue;
  const p=people[id],profile=profiles.get(id);
  const routine=profile&&meetingRoutine(profile,cityMs);
  const privateExit=Array.isArray(trip?.privateExitPath);
  const supported=privateExit?privateEgress&&expandedZones&&trip.privateExitPath.length>=2&&trip.privateExitPath.length<=12:allowed(trip?.fromId);
  const valid=key(id)&&key(trip?.id)&&supported&&allowed(trip.toId)&&time(trip.departCityMs)&&time(trip.departRealMs)&&
    trip.legacyCheckpoint===checkpointIso&&trip.clockRevision===clockRevision&&realMs>=trip.departRealMs&&realMs-trip.departRealMs<=MAX_REAL_TRIP&&
    p?.living_world_trip_id===trip.id&&!p.public_location_id&&!p.private_zone_id&&!p.shared_home_at&&profile&&allowed(routine?.locationId);
  // An in-flight edge is a real movement, even if an agreement ends. Do not
  // invent a new destination or mark the meeting complete on arrival.
  if(!valid){cancel(id,trip,p,"context_changed");continue;}
  const travel=privateExit?(trip.privateExitPath.length-1)*5*60000:5*60000;
  if(cityMs<trip.departCityMs+travel||realMs<=trip.departRealMs)continue;
  if(privateExit){
   if(!validPrivateExitPath(trip.privateExitPath,trip.fromId,trip.toId,trip.departCityMs,cityMs)){cancel(id,trip,p,"route_unavailable");continue;}
   const {living_world_trip_id,...rest}=p,location=getCityLocation(trip.toId);
   people[id]={...rest,location:location.name,current_activity:"Прибытие: "+location.name,public_location_id:trip.toId,public_location_at:nowIso,
    private_zone_id:null,private_zone_at:null,shared_home_at:null,shared_home_morning:false,
    living_world_last_public_position:{locationId:trip.toId,observedAt:nowIso},public_movement:null};
   delete e.journeys[id];record(id,"arrive",{tripId:trip.id,locationId:trip.toId});continue;
  }
  const s=createDecisionState({worldId,cityMs:trip.departCityMs,playerId:"__player__",residents:[{id,locationId:trip.fromId}]});
  const departed=applyWorldDecision(s,{id:"depart",worldId,actorId:id,revision:0,type:"depart",destinationId:trip.toId},trip.departCityMs);
  const arrived=departed.ok&&applyWorldDecision(departed.state,{id:"arrive",worldId,actorId:id,revision:1,type:"arrive",destinationId:trip.toId},cityMs);
  if(!arrived?.ok){cancel(id,trip,p,"route_unavailable");continue;}
  if(trip.carAssetId){
   const evidence=e.journal.find(x=>x.type==="depart"&&x.actorId===id&&x.tripId===trip.id&&x.carAssetId===trip.carAssetId&&x.fromId===trip.fromId&&x.toId===trip.toId);
   const driven=evidence&&recordConfirmedCarTrip(commerce,{actorId:id,assetId:trip.carAssetId,fromId:trip.fromId,toId:trip.toId,route:[trip.fromId,trip.toId],departCityAt:trip.departCityMs,arriveCityAt:cityMs,realAt:realMs,source:"worldlife:"+worldId+":car-trip:"+trip.id});
   if(!driven?.ok){cancel(id,trip,p,"vehicle_context_changed");continue;}
   commerce=driven.state;
  }
  const {living_world_trip_id,...rest}=p,location=getCityLocation(trip.toId);
  people[id]={...rest,location:location.name,current_activity:"Прибытие: "+location.name,public_location_id:trip.toId,public_location_at:nowIso,
   living_world_last_public_position:{locationId:trip.toId,observedAt:nowIso},
   public_movement:updatePublicMovement({public_location_id:trip.fromId,public_location_at:trip.observedAt},trip.toId,nowIso,true)};
  // A final route objective and still-valid leisure routine are both required.
  if(trip.leisureDestinationId===routine?.locationId&&routine.activity==="Свободное время"&&!routine.meetingId){
   const habits=recordLeisureArrival(p.living_world_leisure_habits,{destinationId:trip.leisureDestinationId,locationId:trip.toId,activity:routine.activity,cityMs});
   if(habits!==undefined)people[id].living_world_leisure_habits=habits;
  }
  delete e.journeys[id];record(id,"arrive",{tripId:trip.id,locationId:trip.toId,...(trip.carAssetId?{carAssetId:trip.carAssetId,mode:"car"}:{})});
 }
 if(!pending.some(([id])=>actorAllowed(id))&&pending.length<MAX_PENDING&&allowDepart){
  const candidates=[];
  for(const [id,profile] of profiles){
   if(!actorAllowed(id))continue;
   const routine=meetingRoutine(profile,cityMs);
   if(!allowed(routine?.locationId)||routine.initiativeStay||people[id]?.living_world_trip_id)continue;
   const observed=readResidentMovementAnchor(world,id,new Date(realMs));
   if(!allowed(observed?.locationId)){
    if(privateEgress&&expandedZones){
     const origin=readPrivateExitOrigin(people[id],profile,realMs);
     const path=origin?findPrivateExitPath(origin.locationId,routine.locationId,cityMs):[];
     // Keep the existing private-egress authority separate from social plans.
     if(path.length>1&&(!cityConditionsEnabled||path.slice(1).every((id,i)=>entryAllowed(id,cityMs+i*5*60000)&&entryAllowed(id,cityMs+(i+1)*5*60000)))&&!routine.meetingId&&!routine.needKind&&!routine.lifePlanId&&!routine.initiativeChoice)candidates.push({id,observed:origin,privateExitPath:path,priority:Date.parse(people[id]?.living_world_last_move_at||"")||0});
    }
    continue;
   }
   const s=createDecisionState({worldId,cityMs,playerId:"__player__",residents:[{id,locationId:observed.locationId}]});
   const plan=planResidentDay(s,id,profile,cityMs,{routine:(p,at)=>meetingRoutine(p,at.getTime()),entryAllowed});
   if(plan.status!=="ready"||plan.action?.type!=="depart"||!plan.route?.every(allowed))continue;
   // Check the full destination at estimated arrival, not just the next edge.
   // A changing schedule must not dispatch a new trip to an expired activity.
   if(!time(plan.estimatedArrivalAt))continue;
   const arrivalRoutine=meetingRoutine(profile,plan.estimatedArrivalAt);
   if(!allowed(arrivalRoutine?.locationId)||
      (arrivalRoutine.scheduledZoneId||arrivalRoutine.locationId)!==plan.goal?.destinationId||
      arrivalRoutine.activity!==routine.activity||arrivalRoutine.meetingId!==routine.meetingId||arrivalRoutine.needKind!==routine.needKind||arrivalRoutine.lifePlanId!==routine.lifePlanId||arrivalRoutine.lifePlanStep!==routine.lifePlanStep||arrivalRoutine.initiativeChoice!==routine.initiativeChoice||arrivalRoutine.initiativeChosenAt!==routine.initiativeChosenAt||arrivalRoutine.initiativeStay||arrivalRoutine.cityConditionReason!==routine.cityConditionReason||!entryAllowed(plan.goal.destinationId,plan.estimatedArrivalAt))continue;
   const moved=applyWorldDecision(s,{...plan.action,id:"depart",worldId,actorId:id,revision:0},cityMs);
   if(moved.ok)candidates.push({id,observed,moved,needKind:routine.needKind,lifePlanId:routine.lifePlanId,lifePlanStep:routine.lifePlanStep,initiativeChoice:routine.initiativeChoice,cityConditionReason:routine.cityConditionReason,leisureDestinationId:routine.activity==="Свободное время"&&!routine.meetingId?plan.goal.destinationId:null,priority:Date.parse(people[id]?.living_world_last_move_at||"")||0});
  }
  candidates.sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id));
  for(const {id,observed,moved,privateExitPath,leisureDestinationId,needKind,lifePlanId,lifePlanStep,initiativeChoice,cityConditionReason} of candidates.slice(0,MAX_PENDING-Object.keys(e.journeys).length)){
   const tripId="lw-"+(e.revision+1),toId=privateExitPath?privateExitPath.at(-1):moved.event.toId;
   const registry=vehicleEnabled&&!privateExitPath?readAssetRegistry(commerce,worldId,cityMs,realMs):null;
   const car=registry?.rows.find(a=>a.ownerId===id&&a.kind==="car"&&a.parkedAt===observed.locationId&&a.nextServiceAt>cityMs+5*60000&&planOwnedCarRoute(commerce,{actorId:id,assetId:a.id,fromId:observed.locationId,toId,cityMs})?.route.length===2);
   e.journeys[id]={id:tripId,fromId:observed.locationId,toId,observedAt:observed.observedAt,departCityMs:cityMs,departRealMs:realMs,legacyCheckpoint:checkpointIso,clockRevision,...(car?{carAssetId:car.id}:{}),...(participationStoryId?{participationStoryId}:{}),...(privateExitPath?{privateExitPath}: {}),...(leisureDestinationId?{leisureDestinationId}:{})};
   people[id]={...people[id],location:"В пути",current_activity:"В пути",public_location_id:null,public_location_at:null,public_movement:null,private_zone_id:null,private_zone_at:null,shared_home_at:null,shared_home_morning:false,living_world_trip_id:tripId,living_world_last_move_at:nowIso,
    ...(privateExitPath?{}:{living_world_last_public_position:{locationId:observed.locationId,observedAt:observed.observedAt}})};
   // No private endpoint or path in the public activity journal.
   record(id,"depart",privateExitPath?{tripId,restrictedOrigin:true}:{tripId,fromId:observed.locationId,toId,...(car?{carAssetId:car.id,mode:"car"}:{}),...(needKind?{needKind}:{}),...(lifePlanId?{lifePlanId,lifePlanStep}:{}),...(initiativeChoice?{initiativeChoice}:{}),...(cityConditionReason?{cityConditionReason}:{})});
  }
  if(delta.departures)e.lastDispatchCheckpoint=checkpointIso;
 }
 if(!Object.values(delta).some(Boolean))return no;
 e.lastCommittedAt=nowIso;
 return {changed:true,world:{...world,per_character:people,living_world_execution:e,...(commerce!==world.living_world_city_inventory?{living_world_city_inventory:commerce}:{})},...delta};
}
export function isLiveResidentInTransit(world,id){
 const trip=world?.living_world_execution?.journeys?.[String(id)];
 const person=world?.per_character?.[String(id)];
 return Boolean(key(trip?.id)&&person?.living_world_trip_id===trip.id&&!person.public_location_id&&!person.private_zone_id&&!person.shared_home_at);
}
export function readLiveExecutionSummary(world){
 const e=world?.living_world_execution;
 if(!validExecution(e))return null;
 return {departures:e.departures,arrivals:e.arrivals,cancellations:e.cancellations,inTransit:Object.keys(e.journeys).filter(id=>isLiveResidentInTransit(world,id)).length,lastCommittedAt:e.lastCommittedAt??null};
}
