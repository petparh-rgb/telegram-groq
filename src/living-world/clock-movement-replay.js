import {normalizeEncoreReplay} from "./holiday-encore.js";
import {normalizeNewYearToastsReplay} from "./new-year-toast.js";
import {normalizeNewYearReplay} from "./new-year-attendance.js";
// One atomic rules-only pass across an explicitly requested forward jump.
// The temporary clock is used for simulation only; none of its synthetic
// real timestamps may be committed as real observations.
import {cityClockPending,readCityClock,readCitySkipReplay} from "../city-clock.js";
import {advanceCityOperationalWindow} from "./operational-window.js";

const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const date=s=>typeof s==="string"?Date.parse(s):NaN;

export function advanceSkippedCityMovement({world,worldId,roster,realMs,lastSimulatedAt,expandedZones=false,privateEgress=false}={}){
 const no={changed:false,world};
 const clock=readCityClock(world?.city_clock),replay=readCitySkipReplay(world?.city_clock);
 if(!worldId||!Array.isArray(roster)||roster.length>100||!time(realMs)||!clock||clock.paused||!cityClockPending(world)||
   world.pending_incoming_call||!replay||
   clock.realAnchorMs>realMs)return no;
 const {fromCityMs:from,toCityMs:to,realMs:requested,rate}=replay;
 const previous=world.living_world_execution;
 const priorRevision=previous?.revision??0;
 // Do not simulate a purchase, private hotel check-in, occupied private
 // scene, or car transition in a historical pass. Their dedicated live
 // modules remain the authority over these activities.
 const booking=world.living_world_hotel_booking;
 // An invitation is not a private position and must not freeze ordinary
 // routes, even in a skip that crosses its expiration. The executor can
 // route an accepted invitation to the public lobby, but no replay calls
 // the private check-in transition. Only an actually occupied room is held.
 const reserved=new Set(booking?.worldId===worldId&&booking.status==="occupied"?[booking.hostId,booking.guestId]:[]);
 for(const [id,p] of Object.entries(world.per_character??{})){
  if(p?.living_world_vacation_id||p?.private_zone_id&&!p.shared_home_morning)reserved.add(id);
 }
 for(const [id,tr] of Object.entries(previous?.journeys??{})){
  if(tr?.ownedCar||tr?.participationStoryId||tr?.sofia_home_approach)reserved.add(id);
 }
 const allowedActorIds=roster.map(p=>String(p?.id??"")).filter(id=>id&&!reserved.has(id));
 if(new Set(allowedActorIds).size!==allowedActorIds.length)return no;
 const temp={...world,city_clock:{...clock,rate,realAnchorMs:requested,cityAnchorMs:from,revision:clock.revision-1},
   city_clock_operational_revision:clock.revision-1};
 // Make a single temporal authority inside the isolated simulation.
 const r=advanceCityOperationalWindow({worldId,world:temp,roster,fromCityMs:from,toCityMs:to,
  lastSimulatedAt,expandedZones,privateEgress,allowedActorIds,collectSecurity:true,replayAcceptedFavors:true});
 if(r.steps===0||r.cursor!==to)return no;
 const commit=new Date(realMs).toISOString();
 const instead=at=>Number.isFinite(date(at))&&date(at)>=requested?commit:at;
 const markRaw={...r.world,city_clock:world.city_clock,city_clock_operational_revision:clock.revision};
 const state={...markRaw,per_character:{...markRaw.per_character}};
 for(const [id,p] of Object.entries(state.per_character)){
  if(reserved.has(id)||!p||typeof p!=="object")continue;
  const person={...p};
  for(const key of ["public_location_at","private_zone_at","shared_home_at","living_world_last_move_at"]){
   if(Object.hasOwn(person,key))person[key]=instead(person[key]);
  }
  if(person.public_location_id&&Number.isFinite(date(person.public_location_at)))person.living_world_historical_public_at=person.public_location_at;
  for(const [key,field] of [["living_world_last_public_position","observedAt"],["living_world_home_rest","at"],["living_world_home_egress","leftAt"]]){
   if(person[key])person[key]={...person[key],[field]:instead(person[key][field])};
  }
  if(person.public_movement&&instead(person.public_movement.toAt)!==person.public_movement.toAt)person.public_movement=null;
  if(person.city_npc_home_arrival&&date(person.city_npc_home_arrival.at)>=requested)person.city_npc_home_arrival=null;
  if(person.sofia_shower&&date(person.sofia_shower.arrivedAt)>=requested)person.sofia_shower=null;
  state.per_character[id]=person;
 }
 if(markRaw.living_world_execution){
  const exec=markRaw.living_world_execution;
  state.living_world_execution={...exec,lastCommittedAt:instead(exec.lastCommittedAt),
   journal:exec.journal.map(e=>e.revision>priorRevision?{...e,recordedAt:commit,replayed:true}:e),
   journeys:Object.fromEntries(Object.entries(exec.journeys).map(([id,tr])=>[id,
    {...tr,clockRevision:clock.revision,departRealMs:Math.min(realMs,tr.departRealMs),observedAt:instead(tr.observedAt)}]))};
 }
 if(markRaw.living_world_new_year_arrivals!==world.living_world_new_year_arrivals){
  const kept=normalizeNewYearReplay(markRaw.living_world_new_year_arrivals,world.living_world_new_year_arrivals,worldId,commit);
  if(kept)state.living_world_new_year_arrivals=kept;
  else delete state.living_world_new_year_arrivals;
 }
 if(markRaw.living_world_new_year_toast!==world.living_world_new_year_toast){
  state.living_world_new_year_toast={...markRaw.living_world_new_year_toast,recordedAt:commit,replayed:true};
 }
 if(markRaw.living_world_new_year_toasts!==world.living_world_new_year_toasts){
  state.living_world_new_year_toasts=normalizeNewYearToastsReplay(markRaw,world,worldId,commit);
 }
 if(markRaw.city_holiday_encore!==world.city_holiday_encore)state.city_holiday_encore=normalizeEncoreReplay(markRaw,world,worldId,commit);
 if(markRaw.living_world_presence&&markRaw.living_world_presence!==world.living_world_presence){
  const existing=new Set(world.living_world_presence?.events?.map(e=>e.id)??[]);
  state.living_world_presence={...markRaw.living_world_presence,
   events:markRaw.living_world_presence.events.map(e=>existing.has(e.id)?e:{...e,recordedAt:commit,replayed:true})};
 }
 if(markRaw.living_world_public_appointment_outcomes&&markRaw.living_world_public_appointment_outcomes!==world.living_world_public_appointment_outcomes){
  const existing=new Set(world.living_world_public_appointment_outcomes?.items?.map(e=>e.planId)??[]);
  state.living_world_public_appointment_outcomes={...markRaw.living_world_public_appointment_outcomes,
   items:markRaw.living_world_public_appointment_outcomes.items.map(e=>existing.has(e.planId)?e:{...e,recordedAt:realMs})};
 }
 return {changed:true,world:state,steps:r.steps,arrivals:r.arrivals,observations:r.observations};
}
