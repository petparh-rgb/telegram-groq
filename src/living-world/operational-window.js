import {advanceNewYearToast} from "./new-year-toast.js";
import {appendCityText} from "../city-text-inbox.js";
import {advanceResidentFavors} from "./resident-favors.js";
import {advanceSecurityAssignment} from "./security-assignment.js";
// A deterministic operational slice. The caller supplies a single saved
// clock and persists the returned state atomically. No provider, I/O, or
// permission to invent attendance. Historical replay must supply its own
// isolated logical real clock; never use this to backdate live observations.
import {cityClockPending,cityTimeAt,readCityClock} from "../city-clock.js";
import {advanceLivePublicMovement} from "./live-executor.js";
import {observePublicPlanPresence} from "./live-activity.js";
import {advancePublicAppointmentLifecycle} from "./public-appointment-lifecycle.js";

export const CITY_OPERATION_STEP_MS=5*60_000;
const maxSpan=12*60*60_000;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const planRows=w=>w.living_world_public_appointment_outcomes?.items??[];

export function advanceCityOperationalWindow({worldId,world,roster,fromCityMs,toCityMs,lastSimulatedAt,
  beforeStep,afterStep,allowedActorIds=null,expandedZones=false,privateEgress=false,ownedCarsEnabled=false,collectSecurity=false,replayAcceptedFavors=false}={}){
 const no={world,cursor:fromCityMs,steps:0,departures:0,arrivals:0,cancellations:0,observations:0};
 if(!worldId||!world||!Array.isArray(roster)||roster.length>100||!time(fromCityMs)||!time(toCityMs)||
   toCityMs<=fromCityMs||toCityMs-fromCityMs>maxSpan||(toCityMs-fromCityMs)%CITY_OPERATION_STEP_MS||
   world.pending_incoming_call||cityClockPending(world))return no;
 const clock=readCityClock(world.city_clock),checkpoint=Date.parse(lastSimulatedAt??"");
 const realAt=cityMs=>clock?clock.realAnchorMs+(cityMs-clock.cityAnchorMs)/clock.rate:cityMs;
 const first=realAt(fromCityMs);
 if(clock?.paused||!Number.isFinite(checkpoint)||!time(first)||first<checkpoint||
    clock&&first<clock.realAnchorMs||!time(realAt(toCityMs)))return no;
 let current=world,departures=0,arrivals=0,cancellations=0,observations=0,steps=0;
 for(let cityMs=fromCityMs+CITY_OPERATION_STEP_MS;cityMs<=toCityMs;cityMs+=CITY_OPERATION_STEP_MS){
  const realMs=realAt(cityMs);
  if(cityTimeAt(clock,realMs).getTime()!==cityMs)return no;
  current=typeof beforeStep==="function"?beforeStep(current,{realMs,cityMs}):current;
  const opts={worldId,world:current,roster,realMs,cityMs};
  const moved=advanceLivePublicMovement({...opts,lastSimulatedAt,allowedActorIds,expandedZones,privateEgress,ownedCarsEnabled});
  const present=observePublicPlanPresence({...opts,world:moved.world});
  const afterToast=advanceNewYearToast({...opts,world:present.world});
  current=advancePublicAppointmentLifecycle({...opts,world:afterToast,characters:roster});
  if(replayAcceptedFavors)current=advanceResidentFavors({...opts,world:current,appendText:appendCityText,replay:true});
  if(collectSecurity)current=advanceSecurityAssignment({...opts,world:current,collectOnly:true});
  departures+=moved.departures;arrivals+=moved.arrivals;cancellations+=moved.cancellations;observations+=present.observations;steps++;
  if(typeof afterStep==="function")afterStep(current,{realMs,cityMs});
 }
 return {world:current,cursor:toCityMs,steps,departures,arrivals,cancellations,observations,
   appointments:planRows(current).length};
}
