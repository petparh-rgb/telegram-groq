// LW-07: typed, participant-scoped communication events in the sandbox.
// No Telegram delivery, audio, generated dialogue or production calls.
const MIN=60000;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const own=(o,k)=>Object.hasOwn(o||{},k);
const types=new Set(["send_notice","start_call","accept_call","decline_call","end_call","expire_call"]);
const topics=new Set(["greeting","check_in","meeting_update"]);
const fail=reason=>({ok:false,reason});
const ready=(s,id)=>key(id)&&id!==s.playerId&&own(s.people,id)&&!s.people[id].occupied;
const participants=c=>[c.callerId,c.receiverId].sort();
const live=(c,now)=>["ringing","active"].includes(c.status)&&now<c.expiresAt;
export function isCommunicationDecision(type){return types.has(type);}
export function hasActiveSandboxCall(state,actorId,now){
 return Object.values(state.calls||{}).some(c=>c.status==="active"&&live(c,now)&&participants(c).includes(actorId));
}
export function applyCommunicationDecision(state,p,now){
 const calls=state.calls||{};
 if(p.type==="send_notice"){
  if(p.recipientId===p.actorId||!ready(state,p.recipientId))return fail("recipient_unavailable");
  if(!topics.has(p.topic))return fail("unsupported_notice");
  const ids=[p.actorId,p.recipientId].sort();
  const details={recipientId:p.recipientId,topic:p.topic,participantIds:ids,knownBy:ids};
  if(p.topic==="meeting_update"){
   const meeting=key(p.meetingId)&&own(state.meetings,p.meetingId)?state.meetings[p.meetingId]:null;
   if(!meeting||!ids.includes(meeting.hostId)||!ids.includes(meeting.guestId))return fail("meeting_scope");
   details.meetingId=meeting.id;details.meetingStatus=meeting.status;
  }else if(p.meetingId!==undefined)return fail("unexpected_meeting");
  return {ok:true,calls,details};
 }
 let call;
 if(p.type==="start_call"){
  if(p.recipientId===p.actorId||!ready(state,p.recipientId))return fail("recipient_unavailable");
  if(own(calls,p.id))return fail("duplicate_call");
  if(Object.keys(calls).length>=256)return fail("call_capacity");
  if(Object.values(calls).some(c=>live(c,now)&&participants(c).some(id=>id===p.actorId||id===p.recipientId)))return fail("call_busy");
  if([p.actorId,p.recipientId].some(id=>state.people[id].journey))return fail("in_transit");
  if(now+5*MIN>8640000000000000)return fail("invalid_clock");
  call={id:p.id,callerId:p.actorId,receiverId:p.recipientId,status:"ringing",startedAt:now,expiresAt:now+5*MIN};
 }else{
  if(!key(p.callId)||!own(calls,p.callId))return fail("unknown_call");
  const old=calls[p.callId];
  if(!participants(old).includes(p.actorId))return fail("not_call_participant");
  call={...old};
  if(p.type==="expire_call"){
   if(!["ringing","active"].includes(old.status)||now<old.expiresAt)return fail("call_not_expired");
   call.status=old.status==="ringing"?"missed":"timed_out";call.endedAt=now;
  }else{
   if(!live(old,now))return fail("call_closed");
   if(p.type==="accept_call"||p.type==="decline_call"){
    if(old.status!=="ringing"||old.receiverId!==p.actorId)return fail("only_receiver_may_respond");
    if(p.type==="accept_call"){
     if(!participants(old).every(id=>ready(state,id)&&!state.people[id].journey))return fail("participant_unavailable");
     if(now+60*MIN>8640000000000000)return fail("invalid_clock");
     call.status="active";call.acceptedAt=now;call.expiresAt=now+60*MIN;
    }else{call.status="declined";call.endedAt=now;}
   }else if(p.type==="end_call"){
    if(old.status==="ringing"&&old.callerId!==p.actorId)return fail("only_caller_may_cancel");
    call.status=old.status==="active"?"completed":"cancelled";call.endedAt=now;
   }else return fail("unsupported_action");
  }
 }
 const ids=participants(call);
 return {ok:true,calls:{...calls,[call.id]:call},details:{callId:call.id,callStatus:call.status,participantIds:ids,knownBy:ids}};
}
export function listResidentCalls(state,actorId,now){
 if(!state||!ready(state,actorId)||!Number.isSafeInteger(now)||now<state.cityMs)return [];
 return Object.values(state.calls||{}).filter(c=>participants(c).includes(actorId)).map(c=>({...c,
  status:["ringing","active"].includes(c.status)&&!live(c,now)?(c.status==="ringing"?"missed":"timed_out"):c.status}))
  .sort((a,b)=>b.startedAt-a.startedAt||a.id.localeCompare(b.id));
}
