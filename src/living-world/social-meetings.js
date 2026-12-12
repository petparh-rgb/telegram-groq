// LW-04: ordinary public meetings. Invitations are not attendance.
import {getCityLocation} from "../city-navigation.js";
import {isPublicPlanActivity} from "../city-group-plans.js";
import {isCityPublicAppointmentOpen} from "../city-public-meeting-hours.js";
const MIN=60000,HOUR=60*MIN;
const types=new Set(["invite","accept_invitation","decline_invitation","cancel_invitation","confirm_meeting","expire_invitation"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const own=(o,k)=>Object.hasOwn(o||{},k);
const active=(m,now)=>["pending","accepted"].includes(m.status)&&m.endsAt>now&&(m.status!=="pending"||m.startsAt>now);
const participant=(m,id)=>m.hostId===id||m.guestId===id;
const overlap=(a,b)=>a.startsAt<b.endsAt&&b.startsAt<a.endsAt;
const reserved=(meetings,candidate,ids,now,exclude=null)=>Object.values(meetings).some(m=>m.id!==exclude&&active(m,now)&&
 (m.status==="accepted"||ids.includes(m.hostId))&&ids.some(id=>participant(m,id))&&overlap(m,candidate));
const fail=reason=>({ok:false,reason});
const ready=(state,id)=>id!==state.playerId&&own(state.people,id)&&!state.people[id].occupied;

export function isSocialDecision(type){return types.has(type);}

// Called by the decision reducer after world, revision, actor and action ID
// checks. It returns a state patch; it cannot publish or execute independently.
export function applySocialDecision(state,p,now){
  const meetings=state.meetings||{};
  let meeting;
  if(p.type==="invite"){
    if(!key(p.guestId)||p.guestId===p.actorId||!ready(state,p.guestId))return fail("guest_unavailable");
    if(!isPublicPlanActivity(p.locationId,p.activity)||!getCityLocation(p.locationId)||getCityLocation(p.locationId).private)return fail("invalid_meeting_location");
    if(!time(p.startsAt)||!time(p.endsAt)||p.startsAt<now+5*MIN||p.startsAt>now+24*HOUR||
      p.endsAt-p.startsAt<30*MIN||p.endsAt-p.startsAt>2*HOUR||p.endsAt>now+24*HOUR||!isCityPublicAppointmentOpen(p.locationId,p.startsAt,p.endsAt))return fail("invalid_meeting_time");
    if(own(meetings,p.id))return fail("duplicate_meeting");
    if(Object.keys(meetings).length>=256)return fail("meeting_capacity");
    meeting={id:p.id,hostId:p.actorId,guestId:p.guestId,locationId:p.locationId,activity:p.activity,startsAt:p.startsAt,endsAt:p.endsAt,status:"pending"};
    if(reserved(meetings,meeting,[p.actorId],now)||Object.values(meetings).some(m=>active(m,now)&&m.status==="accepted"&&participant(m,p.guestId)&&overlap(m,meeting)))return fail("schedule_conflict");
    if(Object.values(meetings).filter(m=>active(m,now)&&m.hostId===p.actorId&&m.status==="pending").length>=3)return fail("too_many_pending");
    if(Object.values(meetings).some(m=>active(m,now)&&m.status==="pending"&&participant(m,p.actorId)&&participant(m,p.guestId)))return fail("invitation_already_pending");
  }else{
    if(!key(p.meetingId)||!own(meetings,p.meetingId))return fail("unknown_meeting");
    const old=meetings[p.meetingId];
    if(!participant(old,p.actorId))return fail("not_participant");
    meeting={...old};
    if(p.type==="expire_invitation"){
      if(!["pending","accepted"].includes(old.status)||now<(old.status==="pending"?old.startsAt:old.endsAt))return fail("not_expired");
      meeting.status="expired";
    }else if(p.type==="accept_invitation"||p.type==="decline_invitation"){
      if(old.guestId!==p.actorId)return fail("only_guest_may_respond");
      if(old.status!=="pending"||now>=old.startsAt)return fail("invitation_closed");
      if(p.type==="accept_invitation"){
        if(!ready(state,old.hostId))return fail("host_unavailable");
        if(reserved(meetings,old,[old.hostId,old.guestId],now,old.id))return fail("schedule_conflict");
        meeting.status="accepted";
      }else meeting.status="declined";
    }else if(p.type==="cancel_invitation"){
      if(!active(old,now))return fail("invitation_closed");
      if(old.status==="pending"&&old.hostId!==p.actorId)return fail("only_host_may_cancel_pending");
      meeting.status="cancelled";
    }else if(p.type==="confirm_meeting"){
      if(old.status!=="accepted"||now<old.startsAt||now>=old.endsAt)return fail("meeting_not_due");
      if(![old.hostId,old.guestId].every(id=>ready(state,id)&&!state.people[id].journey&&state.people[id].locationId===old.locationId))return fail("attendance_unconfirmed");
      meeting.status="met";meeting.metAt=now;
    }else return fail("unsupported_action");
  }
  const participantIds=[meeting.hostId,meeting.guestId].sort();
  return {ok:true,meetings:{...meetings,[meeting.id]:meeting},details:{meetingId:meeting.id,meetingStatus:meeting.status,
    participantIds,knownBy:participantIds,locationId:meeting.locationId,activity:meeting.activity,startsAt:meeting.startsAt,endsAt:meeting.endsAt}};
}

// Scope the invitation inbox and show expiration without inventing a meeting.
export function listResidentMeetings(state,actorId,now){
  if(!state||!ready(state,actorId)||!time(now)||now<state.cityMs)return [];
  return Object.values(state.meetings||{}).filter(m=>participant(m,actorId)).map(m=>({...m,
    status:["pending","accepted"].includes(m.status)&&!active(m,now)?"expired":m.status}))
    .sort((a,b)=>a.startsAt-b.startsAt||a.id.localeCompare(b.id));
}
