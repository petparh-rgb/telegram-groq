import {CITY_RUNTIME_INTERVALS} from "./city-runtime.js";
import {advanceMaxInterviewDesk,maxInterviewDeskDue} from "./max-interview-desk.js";
import {advanceCityInterviews,cityInterviewsWorkDue} from "./city-interviews.js";
import {advanceNewYearToast} from "./new-year-toast.js";
import {cityHolidayOuting} from "../city-holiday-season.js";
import {cityClockPending,cityTimeAt,readCityClock} from "../city-clock.js";
import {eligibleNightClubVisitor,isCityNewYearParty} from "../night-club.js";
import {isAgreedPublicPlan} from "./public-invitations-bridge.js";
import {readPublicGroupPlans} from "../city-group-plans.js";
import {advanceLivePublicMovement} from "./live-executor.js";
import {sofiaHomeReturnDue} from "./resident-room-route.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {observePublicPlanPresence} from "./live-activity.js";
import {advancePublicAppointmentLifecycle,publicAppointmentWorkDue} from "./public-appointment-lifecycle.js";

// Even at ×4 the narrative timer steps over 20 city minutes. A short
// appointment can require multiple steps just to leave home and arrive.
// This short, provider-free pass uses actual instants and the existing travel
// and observation authorities. It does not replay a missed live meeting.
export const CITY_APPOINTMENT_POLL_MS=CITY_RUNTIME_INTERVALS.routes;
const LEAD_MS=30*60_000;
export function advanceLiveAppointmentTick({world,worldId,roster,realMs,lastSimulatedAt,expandedZones,privateEgress}={}){
 const clock=readCityClock(world?.city_clock);
 if(!clock||clock.paused||cityClockPending(world)||world.pending_incoming_call||
    !Number.isSafeInteger(realMs)||realMs<clock.realAnchorMs||!Array.isArray(roster))return world;
 const cityMs=cityTimeAt(clock,realMs).getTime(),args={worldId,roster,realMs,cityMs};
 const party=expandedZones&&isCityNewYearParty(new Date(cityMs));
 const due=readPublicGroupPlans(world.public_group_plans,roster,new Date(cityMs))
  .filter(p=>Date.parse(p.starts_at)-LEAD_MS<=cityMs&&isAgreedPublicPlan(world,p,cityMs));
 const returning=expandedZones&&sofiaHomeReturnDue(world,cityMs)&&roster.some(p=>String(p.id)===citySofiaId);
 const actors=[...new Set([...(returning?[citySofiaId]:[]),...due.flatMap(p=>p.participant_ids),...(expandedZones?roster.filter(p=>party?eligibleNightClubVisitor(p):cityHolidayOuting(p,new Date(cityMs))).map(p=>String(p.id)):[])])];
 if(!actors.length&&!publicAppointmentWorkDue(world,worldId,cityMs)&&!cityInterviewsWorkDue(world,worldId,cityMs)&&!maxInterviewDeskDue(world,worldId,cityMs))return world;
 // Responses can create an accepted plan; movement uses the already committed
 // plans only, and the next short pass can route the newly accepted plan.
 const moved=actors.length?advanceLivePublicMovement({...args,world,lastSimulatedAt,expandedZones,privateEgress,
  allowedActorIds:actors,onlyAppointmentDepart:true}):{world};
 const {world:observed}=observePublicPlanPresence({...args,world:moved.world});
 const afterToast=advanceNewYearToast({...args,world:observed});
 const afterAppointments=advancePublicAppointmentLifecycle({...args,world:afterToast,characters:roster,allowReoffer:false});
 const afterResidentInterviews=advanceCityInterviews({...args,world:afterAppointments,characters:roster,allowProposals:false});
 return advanceMaxInterviewDesk({...args,world:afterResidentInterviews,phone:true});
}
