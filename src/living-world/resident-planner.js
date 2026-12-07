// LW-03: pure planning. A plan is an intention, never evidence of attendance.
import {getCityLocation,validateCityMove} from "../city-navigation.js";
import {getCityRoutine} from "../city-routines.js";
import {availableWorldDecisions} from "./decision-engine.js";
import {hasActiveSandboxCall} from "./communications.js";

const STEP_MS=5*60000; // same provisional edge time as LW-01
const HOUR=3600000;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const publicPlace=id=>key(id)&&Boolean(getCityLocation(id)&&!getCityLocation(id).private&&id!=="home");
const bounded=v=>Math.max(0,Math.min(100,Number.isFinite(v)?v:0));
const needsRates={hunger:6,rest:4,recreation:3};
const destinations={hunger:["cafe","restaurant"],rest:["park","waterfront"],recreation:["park","mall","waterfront"]};
const goalKinds=new Set(["errand","meal","rest","recreation","work","training"]);

// A need is a simulation signal, not a medical model. No reduction is inferred
// from a proposed journey, arrival or wait; actual activity must be confirmed.
export function projectResidentNeeds(snapshot,cityMs){
  if(!time(cityMs))throw new TypeError("Invalid needs clock");
  const valid=time(snapshot?.updatedAt)&&snapshot.updatedAt<=cityMs;
  const hours=valid?Math.min(24,(cityMs-snapshot.updatedAt)/HOUR):0;
  return Object.fromEntries(Object.entries(needsRates).map(([name,rate])=>[name,bounded(bounded(snapshot?.[name])+rate*hours)]));
}

export function findDecisionRoute(from,to,cityMs,{entryAllowed=()=>true}={}){
  if(!publicPlace(from)||!publicPlace(to)||!time(cityMs))return [];
  const queue=[[from]],seen=new Set([from]);
  while(queue.length){
    const path=queue.shift(),last=path.at(-1);
    if(last===to)return path;
    const departure=cityMs+(path.length-1)*STEP_MS,arrival=departure+STEP_MS;
    if(!time(arrival))continue;
    for(const id of [...getCityLocation(last).links].sort()){
      if(seen.has(id)||!publicPlace(id)||!entryAllowed(id,departure)||!entryAllowed(id,arrival)||
        !validateCityMove(last,id,new Date(departure))||
        !validateCityMove(last,id,new Date(arrival)))continue;
      seen.add(id);queue.push([...path,id]);
    }
  }
  return [];
}

function currentGoal(goals,cityMs){
  return (Array.isArray(goals)?goals.slice(0,50):[]).filter(g=>g&&key(g.id)&&goalKinds.has(g.kind)&&
    publicPlace(g.destinationId)&&time(g.expiresAt)&&g.expiresAt>cityMs&&
    Number.isFinite(g.priority)&&g.priority>=0&&g.priority<=100)
    .sort((a,b)=>b.priority-a.priority||a.expiresAt-b.expiresAt||a.id.localeCompare(b.id))[0]||null;
}
const status=(kind,extra={})=>({status:kind,action:null,...extra});
function planTo(actor,goal,cityMs,expiresAt=null,entryAllowed=()=>true){
  if(actor.locationId===goal.destinationId)return status("at_destination",{goal});
  const route=findDecisionRoute(actor.locationId,goal.destinationId,cityMs,{entryAllowed});
  if(route.length<2)return status("route_unavailable",{goal});
  const arrivalAt=cityMs+(route.length-1)*STEP_MS;
  if(expiresAt!==null&&arrivalAt>=expiresAt)return status("goal_expires_before_arrival",{goal});
  return status("ready",{goal,route,estimatedArrivalAt:arrivalAt,action:{type:"depart",destinationId:route[1]}});
}

// profile, needs snapshot, goals and city clock come from trusted adapters.
// Existing journeys take precedence. A private routine is not a public visit.
export function planResidentDay(state,actorId,profile={},cityMs=state?.cityMs,{routine=getCityRoutine,entryAllowed=()=>true}={}){
  if(!state||!time(cityMs)||cityMs<state.cityMs||!key(actorId)||actorId===state.playerId||
    !Object.hasOwn(state.people||{},actorId))return status("unavailable");
  const actor=state.people[actorId];
  if(actor.occupied)return status("occupied");
  if(hasActiveSandboxCall(state,actorId,cityMs))return status("on_call");
  if(actor.journey){
    const arrival=availableWorldDecisions(state,actorId,cityMs).find(a=>a.type==="arrive");
    return arrival?status("ready",{action:arrival}):status(cityMs<actor.journey.earliestArrivalAt?"in_transit":"journey_blocked");
  }
  if(!publicPlace(actor.locationId))return status("unknown_position");
  if(profile.id!==actorId)return status("profile_unconfirmed");
  const scheduled=routine(profile,new Date(cityMs));
  if(scheduled?.locationId&&scheduled.activity!=="Свободное время"){
    const destinationId=scheduled.scheduledZoneId||scheduled.locationId;
    if(!publicPlace(destinationId))return status("nonpublic_routine");
    return planTo(actor,{kind:"routine",destinationId,activity:scheduled.activity},cityMs,null,entryAllowed);
  }
  const goal=currentGoal(profile.goals,cityMs);
  if(goal)return planTo(actor,{id:goal.id,kind:goal.kind,destinationId:goal.destinationId},cityMs,goal.expiresAt,entryAllowed);
  const needs=projectResidentNeeds(profile.needs,cityMs);
  const ordered=Object.keys(needs).filter(k=>needs[k]>=65).sort((a,b)=>needs[b]-needs[a]||a.localeCompare(b));
  for(const kind of ordered){
    const preferred=profile.preferences?.[kind];
    const options=destinations[kind].filter(publicPlace).map(destinationId=>({destinationId,route:findDecisionRoute(actor.locationId,destinationId,cityMs,{entryAllowed})}))
      .filter(o=>o.route.length).sort((a,b)=>Number(b.destinationId===preferred)-Number(a.destinationId===preferred)||a.route.length-b.route.length||a.destinationId.localeCompare(b.destinationId));
    if(options.length)return planTo(actor,{kind:"need",need:kind,destinationId:options[0].destinationId},cityMs,null,entryAllowed);
  }
  if(publicPlace(scheduled?.locationId))return planTo(actor,{kind:"optional_routine",destinationId:scheduled.scheduledZoneId||scheduled.locationId},cityMs,null,entryAllowed);
  return status("idle");
}

// Plan up to six ready residents. Only confirmed execution timestamps count
// as service; merely planning or a failed write cannot rotate the queue.
export function selectResidentPlans(state,profiles,cityMs,{lastCommittedAt={},limit=6,routine=getCityRoutine}={}){
  if(!state||!Array.isArray(profiles)||!time(cityMs)||cityMs<state.cityMs)return [];
  const seen=new Set(),rows=[];
  for(const profile of profiles.slice(0,100)){
    if(!key(profile?.id)||seen.has(profile.id))continue;
    seen.add(profile.id);
    const plan=planResidentDay(state,profile.id,profile,cityMs,{routine});
    if(plan.status!=="ready"||!plan.action)continue;
    const explicit=Object.hasOwn(lastCommittedAt,profile.id)?lastCommittedAt[profile.id]:null;
    const last=state.events?.filter(e=>e.actorId===profile.id).at(-1)?.cityMs;
    const candidates=[explicit,last].filter(v=>time(v)&&v<=cityMs);
    rows.push({actorId:profile.id,plan,lastCommittedAt:candidates.length?Math.max(...candidates):-1});
  }
  return rows.sort((a,b)=>a.lastCommittedAt-b.lastCommittedAt||a.actorId.localeCompare(b.actorId))
    .slice(0,Number.isInteger(limit)?Math.max(0,Math.min(6,limit)):6);
}
