// Living World v2: pure, deterministic, public-world sandbox.
// No database, model, Telegram or production side effects.
import {getCityLocation, validateCityMove} from "../city-navigation.js";
import {isSocialDecision,applySocialDecision} from "./social-meetings.js";
import {isCommunicationDecision,applyCommunicationDecision,hasActiveSandboxCall} from "./communications.js";

const key = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value);
const time = value => Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
const own = (object, id) => Object.hasOwn(object || {}, id);
const publicPlace = id => key(id) && Boolean(getCityLocation(id) && !getCityLocation(id).private && id !== "home");
const rejected = (state, reason) => ({ok:false,state,event:null,reason});
const MIN_TRAVEL = 5 * 60000; // virtual city time, conservative initial sandbox default
const MAX_EVENTS = 512;

export function createDecisionState({worldId,cityMs,residents,playerId}){
  if(!key(worldId)||!time(cityMs)||!key(playerId)||!Array.isArray(residents)||residents.length>100)throw new TypeError("Invalid decision state");
  const people=Object.create(null);
  for(const person of residents){
    if(!key(person?.id)||person.id===playerId||own(people,person.id)||
      !(person.locationId===null||publicPlace(person.locationId)))throw new TypeError("Invalid sandbox resident");
    people[person.id]={id:person.id,locationId:person.locationId,occupied:person.occupied===true,journey:null};
  }
  return {worldId,playerId,cityMs,revision:0,people,events:[]};
}

// Each accepted action yields exactly one committed sandbox event. A
// proposal must carry the revision read by its caller. Only a trusted clock
// adapter may supply cityMs. Model text is never an event or evidence.
export function applyWorldDecision(state,proposal,cityMs){
  if(!state||!proposal||!time(cityMs)||cityMs<state.cityMs)return rejected(state,"invalid_clock");
  if(proposal.worldId!==state.worldId)return rejected(state,"wrong_world");
  if(!key(proposal.id)||!key(proposal.actorId))return rejected(state,"invalid_identity");
  if(state.events.some(event=>event.id===proposal.id))return rejected(state,"duplicate_action");
  if(proposal.revision!==state.revision)return rejected(state,"stale_revision");
  if(proposal.actorId===state.playerId||!own(state.people,proposal.actorId))return rejected(state,"unknown_or_player_actor");
  const actor=state.people[proposal.actorId];
  if(actor.occupied)return rejected(state,"actor_occupied");
  let next={...actor},details={},meetings=state.meetings||{},calls=state.calls||{};
  if(hasActiveSandboxCall(state,actor.id,cityMs)&&["depart","arrive","confirm_meeting"].includes(proposal.type))return rejected(state,"actor_on_call");
  if(isCommunicationDecision(proposal.type)){
    const communication=applyCommunicationDecision(state,proposal,cityMs);
    if(!communication.ok)return rejected(state,communication.reason);
    calls=communication.calls;details=communication.details;
  }else if(isSocialDecision(proposal.type)){
    if(proposal.type==="confirm_meeting"&&Object.hasOwn(meetings,proposal.meetingId||"")&&[meetings[proposal.meetingId].hostId,meetings[proposal.meetingId].guestId].includes(actor.id)&&[meetings[proposal.meetingId].hostId,meetings[proposal.meetingId].guestId].some(id=>hasActiveSandboxCall(state,id,cityMs)))return rejected(state,"participant_on_call");
    const social=applySocialDecision(state,proposal,cityMs);
    if(!social.ok)return rejected(state,social.reason);
    meetings=social.meetings;details=social.details;
  }else switch(proposal.type){
    case "depart":{
      if(actor.journey||!publicPlace(actor.locationId)||!publicPlace(proposal.destinationId)||
        !validateCityMove(actor.locationId,proposal.destinationId,new Date(cityMs)))return rejected(state,"route_unavailable");
      if(!time(cityMs+MIN_TRAVEL))return rejected(state,"invalid_clock");
      next.journey={fromId:actor.locationId,toId:proposal.destinationId,departedAt:cityMs,earliestArrivalAt:cityMs+MIN_TRAVEL};
      next.locationId=null;
      details={fromId:actor.locationId,toId:proposal.destinationId,earliestArrivalAt:next.journey.earliestArrivalAt};
      break;
    }
    case "arrive":{
      if(!actor.journey||proposal.destinationId!==actor.journey.toId)return rejected(state,"no_matching_journey");
      if(cityMs<actor.journey.earliestArrivalAt)return rejected(state,"too_early");
      if(!validateCityMove(actor.journey.fromId,actor.journey.toId,new Date(cityMs)))return rejected(state,"destination_unavailable");
      next.locationId=actor.journey.toId;next.journey=null;
      details={locationId:next.locationId};
      break;
    }
    case "cancel_journey":{
      if(!actor.journey)return rejected(state,"no_journey");
      // Location is unknown after cancellation, not fabricated back at origin.
      next.journey=null;next.locationId=null;break;
    }
    case "wait":{
      if(actor.journey||!publicPlace(actor.locationId))return rejected(state,"position_unknown_or_in_transit");
      details={locationId:actor.locationId};break;
    }
    default:return rejected(state,"unsupported_action");
  }
  const event={id:proposal.id,worldId:state.worldId,actorId:actor.id,type:proposal.type,cityMs,revision:state.revision+1,...details};
  const people=Object.assign(Object.create(null),state.people,{[actor.id]:next});
  const result={...state,cityMs,revision:event.revision,people,meetings,calls,events:[...state.events,event].slice(-MAX_EVENTS)};
  return {ok:true,state:result,event,reason:null};
}

// Deterministic action candidates, not an instruction to force behavior.
export function availableWorldDecisions(state,actorId,cityMs){
  if(!state||!time(cityMs)||cityMs<state.cityMs||actorId===state.playerId||!own(state.people,actorId))return [];
  const actor=state.people[actorId];
  if(actor.occupied||hasActiveSandboxCall(state,actorId,cityMs))return [];
  if(actor.journey){
    const choices=[{type:"cancel_journey"}];
    if(cityMs>=actor.journey.earliestArrivalAt&&validateCityMove(actor.journey.fromId,actor.journey.toId,new Date(cityMs)))choices.unshift({type:"arrive",destinationId:actor.journey.toId});
    return choices;
  }
  if(!publicPlace(actor.locationId))return [];
  return [{type:"wait"},...getCityLocation(actor.locationId).links.filter(id=>publicPlace(id)&&validateCityMove(actor.locationId,id,new Date(cityMs))).sort().map(destinationId=>({type:"depart",destinationId}))];
}
