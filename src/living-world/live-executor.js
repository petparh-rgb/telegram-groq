import {isVictoriaHouseholdResident} from "../city-victoria-household.js";
import {recordNewYearArrival} from "./new-year-attendance.js";
import {cityHolidayOuting} from "../city-holiday-season.js";
import {retainEngagedResidentPosts} from "../city-social.js";
import {spokenOutingObjective,settleSpokenOutings} from "./spoken-outing.js";
import {driverWorkObjective} from "./sofia-driver-contact.js";
import {hotelRoomOccupant,hotelRouteObjective} from "./hotel-booking.js";
import {readLifePlanFreeTimeVisit} from "./resident-life-plans.js";
import {adjustCityVenueRoutine} from "../city-venue-life.js";
import {planSofiaHomeApproach,isSofiaHomeApproachTrip,isSofiaAvailableAfterApproach,sofiaHomeApproachActivity} from "./sofia-home-approach.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {showerActivity,showerRoom} from "../city-shower-scene.js";
// First production executor: ordinary public routine movement only.
// Single atomic world-state write by the existing locked background tick.
import {createDecisionState,applyWorldDecision} from "./decision-engine.js";
import {planResidentDay} from "./resident-planner.js";
import {recordLeisureArrival} from "./resident-leisure-habits.js";
import {applyNeedsRoutine} from "./needs-routine.js";
import {cityPlayerMeetingAt} from "../city-player-invitations.js";
import {isAgreedPublicPlan} from "./public-invitations-bridge.js";
import {readPublicGroupPlans,groupPlanId} from "../city-group-plans.js";
import {getCityRoutine,getCityZoneRoutine,personalOuting,isNightParkResident,isStripClubStaff,isSofiaSharedHomeResident} from "../city-routines.js";
import {getCityLocation,isSharedHomeLocation,isStripClubArea,isStripClubOpen} from "../city-navigation.js";
import {CITY_NEW_YEAR_FRIENDS,isCityNewYearParty,isClubRoom,isNightClubOpen} from "../night-club.js";
import {isLiveResidentInTransit,readResidentMovementAnchor,updatePublicMovement,isPublicMovementLocation} from "../city-world-location.js";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {readPrivateExitOrigin,findPrivateExitPath,validPrivateExitPath} from "./private-egress.js";
import {choosePublicRoutineRoom,isSharedCommonRoom,householdRoomObjective,householdRoomOrigin,householdRoute,validHouseholdRoute,readSofiaHomeReturnRecovery} from "./resident-room-route.js";
import {planOwnedCarRoute,readAssetRegistry,recordConfirmedCarTrip} from "./property-assets.js";
import {isCarInUse} from "./car-gift-flow.js";
import {advanceResidentHomeRest,readHomeEgressAnchor,readLegacyOwnHomeExit} from "./resident-night-rest.js";
import {planSofiaGiftCarPickup} from "./sofia-gift-impact.js";
const ordinary=new Set(["center","residential","park","waterfront","cafe","office","mall","restaurant"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const age=v=>/^\d{1,3}$/.test(String(v??"").trim())&&Number(v)>=18&&Number(v)<=120;
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const MAX_PENDING=6,MAX_HOLIDAY_PENDING=18,MAX_JOURNAL=128,MAX_REAL_TRIP=45*60000;
const initial=()=>({version:1,revision:0,departures:0,arrivals:0,cancellations:0,lastDispatchCheckpoint:null,journeys:{},journal:[]});
function validExecution(e){
 return e?.version===1&&[e.revision,e.departures,e.arrivals,e.cancellations].every(n=>Number.isSafeInteger(n)&&n>=0)&&
 e.journeys&&typeof e.journeys==="object"&&!Array.isArray(e.journeys)&&Object.keys(e.journeys).length<=MAX_HOLIDAY_PENDING&&
 Array.isArray(e.journal)&&e.journal.length<=MAX_JOURNAL;
}
// A known interrupted public edge may supply a routing checkpoint, not a
// new observation. A prior home/visit/private origin cannot be reconstructed
// from a public timestamp after its evidence was evicted.
function readCancelledPublicOrigin(worldId,actorId,person,journal,realMs,cityMs,allowed){
 if(person?.location!=="Местоположение не подтверждено"||person.public_location_id||person.public_location_at||
    person.private_zone_id||person.private_zone_at||person.shared_home_at||person.living_world_home_rest||
    person.living_world_home_egress||person.living_world_trip_id||person.living_world_vacation_id)return null;
 const anchor=person.living_world_last_public_position;
 if(!allowed(anchor?.locationId)||!time(Date.parse(anchor?.observedAt||"")))return null;
 const trace=journal.filter(e=>e?.worldId===worldId&&e.actorId===actorId&&
   ["depart","arrive","cancel_journey"].includes(e.type)).slice(-2);
 const [left,cancelled]=trace;
 const dated=e=>time(Date.parse(e?.recordedAt||""))&&Date.parse(e.recordedAt)<=realMs;
 const revision=e=>Number.isSafeInteger(e?.revision)&&e.revision>=1&&e.id==="lw-"+e.revision&&
   Array.isArray(e.knownBy)&&e.knownBy.length===1&&e.knownBy[0]===actorId;
 if(!revision(left)||!revision(cancelled)||!dated(left)||!dated(cancelled)||cancelled.revision<=left.revision||
    !time(left.cityMs)||!time(cancelled.cityMs)||left.cityMs>cancelled.cityMs||cancelled.cityMs>cityMs||
    Date.parse(anchor.observedAt)>Date.parse(left.recordedAt)||Date.parse(left.recordedAt)>Date.parse(cancelled.recordedAt)||
    left.type!=="depart"||left.restrictedOrigin||left.fromId!==anchor.locationId||left.tripId!==left.id||cancelled.type!=="cancel_journey"||
    !["context_changed","route_unavailable"].includes(cancelled.reason))return null;
 return {locationId:anchor.locationId,observedAt:anchor.observedAt,recoveredOrigin:true};
}
export function advanceLivePublicMovement({worldId,world,roster,cityMs,realMs,lastSimulatedAt,allowDepart=true,onlyAppointmentDepart=false,enabled=true,expandedZones=false,privateEgress=false,ownedCarsEnabled=false,allowedActorIds=null,participationStoryId=null,homeConversationPresence=null}){
 const no={changed:false,world,departures:0,arrivals:0,cancellations:0};
 if(!enabled||!key(worldId)||!world||!Array.isArray(roster)||roster.length>100||!time(cityMs)||!time(realMs)||cityClockPending(world)||readCityClock(world.city_clock)?.paused||world.pending_incoming_call)return no;
 // Scoped ticks must neither cancel nor advance another actor's trip.
 if(allowedActorIds!==null&&(!Array.isArray(allowedActorIds)||allowedActorIds.length>100||allowedActorIds.some(id=>!key(id))||new Set(allowedActorIds).size!==allowedActorIds.length))return no;
 const scope=allowedActorIds===null?null:new Set(allowedActorIds);
 const actorAllowed=id=>scope===null||scope.has(id);
 if(scope&&!scope.size)return no;
 if(participationStoryId!==null&&(!key(participationStoryId)||scope===null))return no;
 const allowed=id=>expandedZones?isPublicMovementLocation(id):ordinary.has(id);
 const routineFor=expandedZones?getCityZoneRoutine:getCityRoutine;
 const checkpoint=Date.parse(lastSimulatedAt||"");
 if(!Number.isFinite(checkpoint)||checkpoint>realMs)return no;
 const checkpointIso=new Date(checkpoint).toISOString(),clockRevision=readCityClock(world.city_clock)?.revision??null;
 const old=world.living_world_execution??initial();
 if(!validExecution(old)||old.revision>Number.MAX_SAFE_INTEGER-20)return no;
 const e={...old,journeys:{...old.journeys},journal:[...old.journal]};
 const people={...(world.per_character||{})},profiles=new Map();
 let inventory=world.living_world_city_inventory;
 const assetLedger=ownedCarsEnabled?readAssetRegistry(inventory,worldId,cityMs,realMs):null;
 const cars=assetLedger?.rows.filter(a=>a.kind==="car")||[];
 for(const p of roster){
  const id=String(p?.id??"");
  if(key(id)&&id!=="__player__"&&age(p.age)&&String(p.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс")profiles.set(id,{id,name:p.name,age:p.age,citySchedule:p.citySchedule,cityAddresses:p.cityAddresses,gender:p.gender,cityBusinesses:p.cityBusinesses,cityStaffReleased:p.cityStaffReleased});
 }
 // Only committed, schedule-validated public agreements can override optional
 // routine movement. This is a route objective, not attendance.
 const agreements=readPublicGroupPlans(world.public_group_plans,roster,new Date(cityMs))
  .filter(plan=>isAgreedPublicPlan(world,plan,cityMs));
 const meetingFor=(id,at)=>agreements.find(p=>p.participant_ids.includes(id)&&Date.parse(p.starts_at)-30*60000<=at&&at<Date.parse(p.ends_at));
 const meetingRoutine=(profile,at)=>{
  const date=new Date(at);
  let routine=routineFor(profile,date) || personalOuting(profile,date,true);
  const household=expandedZones?householdRoomObjective(profile,world,at):null;
  // Travel to the district using ordinary public edges; the final protected
  // house entry is a separate authorized journey, never a public destination.
  if(routine?.locationId==="home"&&household)routine={locationId:"residential",activity:"Возвращается домой"};
  // This is a shared calendar destination, not a confirmed encounter.
  if(routine?.cityHoliday==="new-year")return routine;
  const appointment=cityPlayerMeetingAt(world,profile.id,at);
  if(isStripClubStaff(profile))return routine;
  if(isNightParkResident(profile)){
   if(routine?.locationId==="park"&&appointment?.locationId==="park"&&allowed("park"))return {
    locationId:"park",activity:"Запланированная встреча",meetingId:appointment.id,playerAppointment:true
   };
   return routine;
  }
  if(expandedZones)routine=choosePublicRoutineRoom(routine,people[profile.id],realMs);
  const driverWork=expandedZones&&scope===null&&driverWorkObjective({world,roster,actorId:profile.id,cityMs:at});
  if(routine?.locationId&&routine.activity!=="Свободное время"&&!routine.plannedHomeRest&&!routine.sofiaSupplementalShift&&!driverWork)return routine;
  if(appointment&&allowed(appointment.locationId))return {locationId:appointment.locationId,activity:"Запланированная встреча",meetingId:appointment.id,playerAppointment:true};
  const meeting=meetingFor(profile.id,at);
  if(meeting&&allowed(meeting.location_id))return {locationId:meeting.location_id,activity:"Совместная встреча",meetingId:groupPlanId(meeting)};
  const hotel=scope===null&&hotelRouteObjective(world,worldId,profile.id,at);
  if(hotel&&allowed(hotel.locationId))return hotel;
  if(driverWork&&allowed(driverWork.locationId))return driverWork;
  const outing=spokenOutingObjective(world,worldId,profile.id,at);
  if(outing&&allowed(outing.locationId))return outing;
  if(routine?.sofiaSupplementalShift)return routine;
  const winter=expandedZones&&participationStoryId===null&&cityHolidayOuting(profile,date);
  if(routine?.plannedHomeRest){
   if(!isSofiaSharedHomeResident(profile)&&winter&&allowed(winter.locationId)&&allowed(winter.scheduledZoneId)&&!people[profile.id]?.living_world_home_rest)return winter;
   const current=people[profile.id]?.public_location_id,at=Date.parse(people[profile.id]?.public_location_at||"");
   const nightclub=isClubRoom(current)&&isNightClubOpen(date);
   const nightlife=nightclub||(isStripClubArea(current)&&isStripClubOpen(date));
   const hour=date.getUTCHours();
   const mayStay=isSofiaSharedHomeResident(profile)?nightclub&&(hour>=22||hour<2):nightlife;
   if(mayStay&&Number.isFinite(at)&&realMs>=at&&realMs-at<30*60000&&allowed(current))
    return {...routine,locationId:current,plannedHomeRest:false};
   return routine;
  }
  const adapted=applyNeedsRoutine(routine,{needs:world.living_world_resident_needs?.[profile.id],habits:people[profile.id]?.living_world_leisure_habits,cityMs:at});
  if(adapted?.needKind==="rest"&&allowed(adapted.locationId))return adapted;
  const projectVisit=expandedZones?readLifePlanFreeTimeVisit({world,worldId,actorId:profile.id,cityMs:at}):null;
  if(projectVisit&&allowed(projectVisit.locationId))return projectVisit;
  const ordinaryRoutine=winter&&allowed(winter.locationId)&&allowed(winter.scheduledZoneId)?winter:
   allowed(adapted?.locationId)?adapted:routine;
  return expandedZones?adjustCityVenueRoutine({world,worldId,roster,routine:ordinaryRoutine,character:profile,realMs,cityMs:at}):ordinaryRoutine;
 };
 const nowIso=new Date(realMs).toISOString(),delta={departures:0,arrivals:0,cancellations:0};
 let restChanged=false,holidayArrivals=world.living_world_new_year_arrivals;
 function record(actorId,type,details){
  const rev=++e.revision;
  const event={id:"lw-"+rev,worldId,actorId,type,cityMs,recordedAt:nowIso,revision:rev,knownBy:[actorId],...details};
  e.journal=[...e.journal,event].slice(-MAX_JOURNAL);
  if(type==="arrive")holidayArrivals=recordNewYearArrival(holidayArrivals,worldId,event);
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
 const processedActors=new Set(pending.map(([id])=>id));
 for(const [id,trip] of pending){
  if(!actorAllowed(id))continue;
  const p=people[id],profile=profiles.get(id);
  const routine=profile&&meetingRoutine(profile,cityMs);
  const privateExit=Array.isArray(trip?.privateExitPath);
  const ordinaryHousehold=Array.isArray(trip?.householdPath);
  const approach=ordinaryHousehold&&isSofiaHomeApproachTrip(id,trip);
  const currentHousehold=ordinaryHousehold&&expandedZones&&profile&&(approach
    ?{locationId:trip.toId,activity:sofiaHomeApproachActivity}:householdRoomObjective(profile,world,cityMs));
  // The five-minute real poll can advance a full city hour at ×12.
  // Finish a committed common-room edge on that first poll, but never
  // relax timed bathroom access or revive an old/private route.
  const missedCommonRoomPoll=ordinaryHousehold&&!currentHousehold&&expandedZones&&profile&&isSharedCommonRoom(trip.toId)&&
    cityMs>=trip.departCityMs&&cityMs-trip.departCityMs<=60*60000&&
    householdRoomObjective(profile,world,trip.departCityMs)?.locationId===trip.toId;
  const supported=ordinaryHousehold
    ? Boolean(currentHousehold||missedCommonRoomPoll)&&!privateExit&&trip.householdPath.length>=2&&trip.householdPath.length<=3
    : privateExit?privateEgress&&expandedZones&&trip.privateExitPath.length>=2&&trip.privateExitPath.length<=12:allowed(trip?.fromId);
  const valid=key(id)&&key(trip?.id)&&supported&&(ordinaryHousehold||allowed(trip.toId))&&time(trip.departCityMs)&&time(trip.departRealMs)&&
    (trip.legacyCheckpoint===checkpointIso||ordinaryHousehold&&trip.sofiaHomeReturn===true&&id===citySofiaId)&&trip.clockRevision===clockRevision&&realMs>=trip.departRealMs&&realMs-trip.departRealMs<=MAX_REAL_TRIP&&
    p?.living_world_trip_id===trip.id&&!p.public_location_id&&!p.private_zone_id&&!p.shared_home_at&&profile;
  // A routine or appointment authorizes departure, not occupancy at the
  // next poll. Settle the committed edge against its own geometry and access
  // checks even when the actor's leisure/work window has now ended. An
  // expired meeting is still not attendance; that requires separate proof.
  if(!valid){cancel(id,trip,p,"context_changed");continue;}
  const own=trip.ownedCar;
  if(own){
   const route=ownedCarsEnabled&&planOwnedCarRoute(inventory,{actorId:id,assetId:own.assetId,fromId:trip.fromId,toId:trip.toId,cityMs:trip.departCityMs});
   if(!route||!Array.isArray(own.route)||JSON.stringify(own.route)!==JSON.stringify(route.route)||!route.route.every(allowed)){
    cancel(id,trip,p,"route_unavailable");continue;
   }
   if(cityMs<route.earliestArrivalAt||realMs<=trip.departRealMs)continue;
   const confirmed=recordConfirmedCarTrip(inventory,{...route,actorId:id,arriveCityAt:cityMs,realAt:realMs,source:"worldlife:"+worldId+":own-drive:"+trip.id});
   if(!confirmed.ok){cancel(id,trip,p,"route_unavailable");continue;}
   inventory=confirmed.state;
   const {living_world_trip_id,...rest}=p,location=getCityLocation(trip.toId);
   people[id]={...rest,location:location.name,current_activity:"Приехал на своей машине",public_location_id:trip.toId,public_location_at:nowIso,
    living_world_last_public_position:{locationId:trip.toId,observedAt:nowIso},
    public_movement:trip.recoveredOrigin?null:updatePublicMovement({public_location_id:trip.fromId,public_location_at:trip.observedAt},trip.toId,nowIso,true)};
   delete e.journeys[id];record(id,"arrive",{tripId:trip.id,locationId:trip.toId,mode:"owned_car"});continue;
  }
  const travel=ordinaryHousehold?(trip.householdPath.length-1)*5*60000:privateExit?(trip.privateExitPath.length-1)*5*60000:5*60000;
  if(cityMs<trip.departCityMs+travel||realMs<=trip.departRealMs)continue;
  if(ordinaryHousehold){
   if(!validHouseholdRoute(trip.householdPath,trip.fromId,trip.toId,trip.departCityMs,profile)||
      !validHouseholdRoute(trip.householdPath,trip.fromId,trip.toId,cityMs,profile)){cancel(id,trip,p,"route_unavailable");continue;}
   const {living_world_trip_id,...rest}=p,location=getCityLocation(trip.toId);
   people[id]={...rest,location:location.name,current_activity:currentHousehold?.locationId===location.id?currentHousehold.activity:"Прибытие: "+location.name,
    public_location_id:null,public_location_at:null,public_movement:null,private_zone_id:location.id,private_zone_at:nowIso,
    city_npc_home_arrival:location.id===showerRoom?null:{locationId:location.id,at:nowIso,
     ...(approach?{intent:"sofia_home_approach",playerAt:trip.sofia_home_approach.playerAt}:{})},
    sofia_shower:location.id===showerRoom&&currentHousehold?.activity===showerActivity?
     {startedCityMs:cityMs,clockRevision,arrivedAt:nowIso}:null,
    shared_home_at:null,shared_home_morning:!approach&&!householdRoomObjective(profile,world,trip.departCityMs)?.eveningReturn};
   // Household geometry stays server-local. The movement counter is real,
   // but neither this room nor its route enters shared/public activity feeds.
   delete e.journeys[id];record(id,"arrive",{tripId:trip.id,restrictedOrigin:true});continue;
  }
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
  const {living_world_trip_id,...rest}=p,location=getCityLocation(trip.toId);
  people[id]={...rest,location:location.name,current_activity:"Прибытие: "+location.name,public_location_id:trip.toId,public_location_at:nowIso,
   living_world_last_public_position:{locationId:trip.toId,observedAt:nowIso},
   public_movement:trip.recoveredOrigin?null:updatePublicMovement({public_location_id:trip.fromId,public_location_at:trip.observedAt},trip.toId,nowIso,true)};
  // A final route objective and still-valid leisure routine are both required.
  if(trip.leisureDestinationId===routine?.locationId&&routine?.activity==="Свободное время"&&!routine.meetingId){
   const habits=recordLeisureArrival(p.living_world_leisure_habits,{destinationId:trip.leisureDestinationId,locationId:trip.toId,activity:routine.activity,cityMs});
   if(habits!==undefined)people[id].living_world_leisure_habits=habits;
  }
  delete e.journeys[id];record(id,"arrive",{tripId:trip.id,locationId:trip.toId});
 }
 if(participationStoryId===null){
  for(const [id,profile] of profiles){
   if(!actorAllowed(id)||e.journeys[id]||!people[id]||hotelRoomOccupant(world,id))continue;
   // Returning early leaves the evening free at home; bedtime is still 22:00.
   const hour=new Date(cityMs).getUTCHours();
   if(isSofiaSharedHomeResident(profile)&&hour>=20&&hour<22)continue;
   const update=advanceResidentHomeRest({person:people[id],home:profile.cityAddresses?.home,world,worldId,actorId:id,
    routine:meetingRoutine(profile,cityMs),realMs,cityMs,requireSharedHouseEntry:expandedZones&&(isSofiaSharedHomeResident(profile)||isVictoriaHouseholdResident(profile)&&profile.cityAddresses?.home?.unitId==="home"),requireBedroom:expandedZones&&isVictoriaHouseholdResident(profile)&&profile.cityAddresses?.home?.unitId==="home"});
   if(update!==people[id]){people[id]=update;restChanged=true;}
  }
 }
 const tripLimit=expandedZones&&isCityNewYearParty(new Date(cityMs))?MAX_HOLIDAY_PENDING:MAX_PENDING;
 if(allowDepart&&Object.keys(e.journeys).length<tripLimit){
  const candidates=[];
  for(const [id,profile] of profiles){
   if(!actorAllowed(id)||processedActors.has(id)||hotelRoomOccupant(world,id)||people[id]?.living_world_vacation_id||people[id]?.living_world_vacation_rest_until>cityMs)continue;
   const routine=meetingRoutine(profile,cityMs);
   const sofiaHomeReturn=expandedZones&&id===citySofiaId&&routine?.plannedHomeRest===true;
   const victoriaHomeReturn=expandedZones&&isVictoriaHouseholdResident(profile)&&profile.cityAddresses?.home?.unitId==="home"&&routine?.plannedHomeRest===true;
   if(onlyAppointmentDepart&&!routine?.meetingId&&!routine?.outingId&&!routine?.cityHoliday&&!sofiaHomeReturn&&!victoriaHomeReturn)continue;
   if(people[id]?.living_world_trip_id||people[id]?.living_world_home_rest)continue;
   if(expandedZones&&id===citySofiaId&&!participationStoryId&&routine?.cityHoliday!=="new-year"){
    if(!routine?.meetingId&&isSofiaAvailableAfterApproach(people[id],realMs))continue;
    const approach=!routine?.meetingId&&!cityPlayerMeetingAt(world,id,cityMs+15*60_000)&&
      planSofiaHomeApproach({worldId,world,realMs,cityMs,presence:homeConversationPresence});
    if(approach){
     const origin=householdRoomOrigin(people[id],realMs);
     const path=origin&&householdRoute(origin.locationId,approach.locationId,cityMs);
     if(path?.length>1){
      candidates.push({id,observed:origin,householdPath:path,sofiaApproach:approach,priority:-1});
      continue;
     }
    }
   }
   if(!allowed(routine?.locationId))continue;
   const observed=people[id]?.living_world_home_rest?null:readHomeEgressAnchor(people[id],profile.cityAddresses?.home,realMs)||readResidentMovementAnchor({...world,per_character:people},id,new Date(realMs))||
     (participationStoryId===null?(readLegacyOwnHomeExit(people[id],profile.cityAddresses?.home,realMs)||
       readCancelledPublicOrigin(worldId,id,people[id],old.journal,realMs,cityMs,allowed)):null);
   const household=expandedZones&&householdRoomObjective(profile,world,cityMs);
   if(household&&(!household.eveningReturn||routine.plannedHomeRest)&&!routine.hotelAppointment&&!routine.driverWork&&!routine.meetingId){
    const origin=householdRoomOrigin(people[id],realMs)||(observed?.locationId==="residential"?observed:null)||
      (sofiaHomeReturn?readSofiaHomeReturnRecovery(profile,people[id],realMs):null);
    if(origin&&(!origin.recoveredOrigin||origin.sharedHomeReturnRecovery)){
     const path=householdRoute(origin.locationId,household.locationId,cityMs,profile);
     const arrival=path.length>1&&householdRoomObjective(profile,world,cityMs+(path.length-1)*5*60000);
     if(arrival?.locationId===household.locationId)candidates.push({id,observed:origin,householdPath:path,sofiaHomeReturn,priority:sofiaHomeReturn||victoriaHomeReturn||routine?.hotelAppointment?-1:Date.parse(people[id]?.living_world_last_move_at||"")||0});
     // The co-resident stays in the room until a real next route is available.
     continue;
    }
   }
   if(!allowed(observed?.locationId)){
    if(privateEgress&&expandedZones){
     const person=people[id],sharedAt=Date.parse(person?.shared_home_at??"");
     const ownDoor=(routine.outingId||routine.meetingId||routine.cityHoliday==="new-year")&&profile.cityAddresses?.home?.unitId==="home"&&!person?.private_zone_id&&
      Number.isFinite(sharedAt)&&sharedAt<=realMs?{locationId:"home",observedAt:new Date(sharedAt).toISOString()}:null;
     const origin=readPrivateExitOrigin(person,profile,realMs)||ownDoor;
     const path=origin?findPrivateExitPath(origin.locationId,routine.locationId,cityMs):[];
     // Keep the existing private-egress authority separate from social plans.
     const ownHome=origin&&profile.cityAddresses?.home?.unitId==="home"&&isSharedHomeLocation(origin.locationId);
     if(path.length>1&&(!routine.meetingId||routine.playerAppointment||routine.hotelAppointment||routine.driverWork||ownHome)&&!routine.needKind)candidates.push({id,observed:origin,privateExitPath:path,priority:routine?.hotelAppointment?-1:Date.parse(people[id]?.living_world_last_move_at||"")||0});
    }
    continue;
   }
   const s=createDecisionState({worldId,cityMs,playerId:"__player__",residents:[{id,locationId:observed.locationId}]});
   const goal=getCityLocation(routine.scheduledZoneId||routine.locationId);
   const main=getCityLocation(goal?.parent||goal?.id);
   if(main&&allowed(main.id)&&getCityLocation(observed.locationId)?.parent!==main.id&&observed.locationId!==main.id){
    let pickup=false;
    for(const a of cars.filter(x=>x.ownerId===id&&!isCarInUse(world,x.id,cityMs))){
     if(a.parkedAt!==observed.locationId&&!getCityLocation(observed.locationId)?.links.includes(a.parkedAt))continue;
     const route=planOwnedCarRoute(inventory,{actorId:id,assetId:a.id,fromId:a.parkedAt,toId:main.id,cityMs});
     if(!route||!route.route.every(allowed))continue;
     const arrival=meetingRoutine(profile,route.earliestArrivalAt+(a.parkedAt===observed.locationId?0:5*60000));
     if(!arrival||arrival.locationId!==routine.locationId||arrival.scheduledZoneId!==routine.scheduledZoneId||arrival.activity!==routine.activity||arrival.meetingId!==routine.meetingId)continue;
     const priority=Date.parse(people[id]?.living_world_last_move_at||"")||0;
     if(a.parkedAt===observed.locationId){
      candidates.push({id,observed,ownedCar:route,priority});pickup=true;break;
     }
     const moved=applyWorldDecision(s,{id:"depart",worldId,actorId:id,revision:0,type:"depart",destinationId:a.parkedAt},cityMs);
     if(moved.ok){candidates.push({id,observed,moved,priority});pickup=true;break;}
    }
    if(pickup)continue;
    if(!routine.meetingId&&routine.activity==="Свободное время"){
     const step=planSofiaGiftCarPickup({world,ledger:assetLedger,character:profile,fromId:observed.locationId,toId:main.id,cityMs,allowed,
      planStillFits:arrivalAt=>{
       const arrival=meetingRoutine(profile,arrivalAt);
       return arrival?.locationId===routine.locationId&&arrival.scheduledZoneId===routine.scheduledZoneId&&arrival.activity===routine.activity&&!arrival.meetingId;
      }});
     if(step){
      const moved=applyWorldDecision(s,{id:"depart",worldId,actorId:id,revision:0,type:"depart",destinationId:step},cityMs);
      if(moved.ok){candidates.push({id,observed,moved,priority:routine?.hotelAppointment?-1:Date.parse(people[id]?.living_world_last_move_at||"")||0});continue;}
     }
    }
   }
   const plan=planResidentDay(s,id,profile,cityMs,{routine:(p,at)=>meetingRoutine(p,at.getTime())});
   if(plan.status!=="ready"||plan.action?.type!=="depart"||!plan.route?.every(allowed))continue;
   // Check the full destination at estimated arrival, not just the next edge.
   // A changing schedule must not dispatch a new trip to an expired activity.
   if(!time(plan.estimatedArrivalAt))continue;
   const arrivalRoutine=meetingRoutine(profile,plan.estimatedArrivalAt);
   if(!allowed(arrivalRoutine?.locationId)||
      (arrivalRoutine.scheduledZoneId||arrivalRoutine.locationId)!==plan.goal?.destinationId||
      arrivalRoutine.activity!==routine.activity||arrivalRoutine.meetingId!==routine.meetingId||arrivalRoutine.needKind!==routine.needKind)continue;
   const moved=applyWorldDecision(s,{...plan.action,id:"depart",worldId,actorId:id,revision:0},cityMs);
   if(moved.ok)candidates.push({id,observed,moved,sofiaHomeReturn,needKind:routine.needKind,leisureDestinationId:routine.activity==="Свободное время"&&!routine.meetingId?plan.goal.destinationId:null,priority:sofiaHomeReturn||victoriaHomeReturn||routine?.hotelAppointment?-1:Date.parse(people[id]?.living_world_last_move_at||"")||0});
  }
  const spokenFirst=new Set(candidates.filter(({id})=>spokenOutingObjective(world,worldId,id,cityMs)).map(({id})=>id));
  const appointmentFirst=new Set(candidates.filter(({id})=>meetingRoutine(profiles.get(id),cityMs)?.meetingId).map(({id})=>id));
  const holidayFirst=id=>expandedZones&&isCityNewYearParty(new Date(cityMs))&&CITY_NEW_YEAR_FRIENDS.includes(id);
 candidates.sort((a,b)=>Number(holidayFirst(b.id))-Number(holidayFirst(a.id))||Number(appointmentFirst.has(b.id))-Number(appointmentFirst.has(a.id))||Number(spokenFirst.has(b.id))-Number(spokenFirst.has(a.id))||a.priority-b.priority||a.id.localeCompare(b.id));
  for(const {id,observed,moved,privateExitPath,householdPath,leisureDestinationId,needKind,ownedCar,sofiaApproach,sofiaHomeReturn} of candidates.slice(0,tripLimit-Object.keys(e.journeys).length)){
   const tripId="lw-"+(e.revision+1),toId=ownedCar?ownedCar.toId:householdPath?householdPath.at(-1):privateExitPath?privateExitPath.at(-1):moved.event.toId;
   e.journeys[id]={id:tripId,fromId:observed.locationId,toId,observedAt:observed.observedAt,departCityMs:cityMs,departRealMs:realMs,legacyCheckpoint:checkpointIso,clockRevision,...(participationStoryId?{participationStoryId}:{}),...(privateExitPath?{privateExitPath}: {}),...(householdPath?{householdPath}:{}),...(sofiaHomeReturn?{sofiaHomeReturn:true}:{}),...(sofiaApproach?{sofia_home_approach:sofiaApproach}:{}),...(ownedCar?{ownedCar:{assetId:ownedCar.assetId,route:ownedCar.route}}:{}),...(leisureDestinationId?{leisureDestinationId}:{}),...(observed.recoveredOrigin?{recoveredOrigin:true}:{})};
   people[id]={...people[id],location:"В пути",current_activity:ownedCar?"Едет на своей машине":"В пути",public_location_id:null,public_location_at:null,public_movement:null,private_zone_id:null,private_zone_at:null,shared_home_at:null,shared_home_morning:false,sofia_shower:null,living_world_home_egress:null,living_world_home_rest:null,living_world_trip_id:tripId,living_world_last_move_at:nowIso,
    ...(sofiaApproach?{sofia_home_approach_day:sofiaApproach.day}:{}),
    ...(privateExitPath||householdPath||readLegacyOwnHomeExit(people[id],profiles.get(id)?.cityAddresses?.home,realMs)?{}:{living_world_last_public_position:{locationId:observed.locationId,observedAt:observed.observedAt}})};
   // No private endpoint or path in the public activity journal.
   record(id,"depart",privateExitPath||householdPath||observed.recoveredOrigin?{tripId,restrictedOrigin:true}:{tripId,fromId:observed.locationId,toId,...(ownedCar?{mode:"owned_car"}:{}),...(needKind?{needKind}:{})});
  }
  if(delta.departures)e.lastDispatchCheckpoint=checkpointIso;
 }
 if(!restChanged&&!Object.values(delta).some(Boolean)){
  const settled=settleSpokenOutings(world,worldId,cityMs);
  return settled===world?no:{...no,changed:true,world:settled};
 }
 e.lastCommittedAt=nowIso;
 const evicted=old.journal.slice(0,Math.max(0,old.journal.length+(e.revision-old.revision)-MAX_JOURNAL));
 const retained=evicted.length?retainEngagedResidentPosts({world,worldId,roster,realMs,cityMs,evicted}):world;
 const moved={...retained,per_character:people,living_world_execution:e,...(holidayArrivals!==world.living_world_new_year_arrivals?{living_world_new_year_arrivals:holidayArrivals}:{}),...(inventory!==world.living_world_city_inventory?{living_world_city_inventory:inventory}:{})};
 return {changed:true,world:settleSpokenOutings(moved,worldId,cityMs),...delta};
}
export {isLiveResidentInTransit};
export function readLiveExecutionSummary(world){
 const e=world?.living_world_execution;
 if(!validExecution(e))return null;
 return {departures:e.departures,arrivals:e.arrivals,cancellations:e.cancellations,inTransit:Object.keys(e.journeys).filter(id=>isLiveResidentInTransit(world,id)).length,lastCommittedAt:e.lastCommittedAt??null};
}

/** Public road segments only. Never expose a private handoff or a car key. */
export function projectOwnedCarTraffic({world,worldId,cityMs,realMs}={}){
 const inventory=world?.living_world_city_inventory;
 if(!worldId||!time(cityMs)||!time(realMs)||!readAssetRegistry(inventory,worldId,cityMs,realMs))return [];
 const traffic=[];
 for(const [actorId,trip] of Object.entries(world.living_world_execution?.journeys??{}).slice(0,MAX_HOLIDAY_PENDING)){
  if(!trip?.ownedCar||!isLiveResidentInTransit(world,actorId)||!time(trip.departCityMs)||!time(trip.departRealMs)||
    trip.departCityMs>cityMs||trip.departRealMs>realMs||realMs-trip.departRealMs>MAX_REAL_TRIP)continue;
  const route=planOwnedCarRoute(inventory,{actorId,assetId:trip.ownedCar.assetId,fromId:trip.fromId,toId:trip.toId,cityMs:trip.departCityMs});
  if(!route||JSON.stringify(route.route)!==JSON.stringify(trip.ownedCar.route)||cityMs>=route.earliestArrivalAt)continue;
  const index=Math.min(route.route.length-2,Math.floor((cityMs-trip.departCityMs)/(5*60000)));
  traffic.push({fromId:route.route[index],toId:route.route[index+1]});
 }
 return traffic;
}
