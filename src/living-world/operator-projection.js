// Operator-only projection. Pure read of an already authorized world snapshot.
// NOT an authorization boundary: caller must verify administrator and resolve
// worldId and roster server-side. Never expose this via the ordinary city API.
import {normalizePublicLocation,projectWorldLocation,readLastKnownPublicPosition,isPublicMovementLocation} from "../city-world-location.js";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {readLivePlanningSummary} from "./live-planning.js";
import {readLiveExecutionSummary,isLiveResidentInTransit} from "./live-executor.js";
import {readPublicCheckpointSummary} from "./live-checkpoints.js";
import {isResidentOriginPosition} from "./resident-origins.js";
import {projectPublicInvitations} from "./public-invitations-bridge.js";
import {summarizeLeisureHabits} from "./resident-leisure-habits.js";

const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const date=v=>typeof v==="string"?Date.parse(v):NaN;
const ordinary={has:isPublicMovementLocation};
const age=v=>/^\d{1,3}$/.test(String(v??"").trim())&&Number(v)>=18&&Number(v)<=120;
const planCodes=new Set(["ready","at_destination","idle","occupied","unknown_position","nonpublic_routine","route_unavailable","goal_expires_before_arrival","unavailable"]);
const cancelCodes=new Set(["context_changed","route_unavailable"]);
const eventTypes=new Set(["depart","arrive","cancel_journey"]);
const unknownModules=["memory","relationships","phone","ai_providers","supabase","railway"];
const unknown=()=>({status:"unavailable"});
const iso=ms=>new Date(ms).toISOString();
const validAt=(value,now)=>time(date(value))&&date(value)<=now;
const publicId=id=>normalizePublicLocation(id)||null;
const tripKey=id=>typeof id==="string"&&/^lw-[1-9]\d{0,15}$/.test(id);
function executionEvents(e,worldId,ids,realMs,cityMs){
 const seen=new Set(),out=[];
 for(const raw of e.journal){
  if(!raw||raw.worldId!==worldId||!ids.has(raw.actorId)||!eventTypes.has(raw.type)||
   !Number.isSafeInteger(raw.revision)||raw.revision<1||raw.revision>e.revision||raw.id!=="lw-"+raw.revision||
   seen.has(raw.id)||!time(raw.cityMs)||raw.cityMs>cityMs||!validAt(raw.recordedAt,realMs)||
   !Array.isArray(raw.knownBy)||raw.knownBy.length!==1||raw.knownBy[0]!==raw.actorId)continue;
  const item={id:raw.id,actorId:raw.actorId,type:raw.type,cityMs:raw.cityMs,recordedAt:iso(date(raw.recordedAt)),revision:raw.revision};
  if(raw.type==="depart"){
   if(!tripKey(raw.tripId)||raw.tripId!==raw.id||!ordinary.has(raw.fromId)||!ordinary.has(raw.toId)||raw.fromId===raw.toId)continue;
   Object.assign(item,{tripId:raw.tripId,fromId:raw.fromId,toId:raw.toId});
   if(["rest","recreation"].includes(raw.needKind))item.needKind=raw.needKind;
  }else if(raw.type==="arrive"){
   if(!tripKey(raw.tripId)||!ordinary.has(raw.locationId))continue;
   Object.assign(item,{tripId:raw.tripId,locationId:raw.locationId});
  }else{
   // Current executor does not store a tripId for cancellations. Do not guess it.
   item.tripId=null;item.reason=cancelCodes.has(raw.reason)?raw.reason:null;
  }
  seen.add(raw.id);out.push(item);
 }
 return out.sort((a,b)=>b.revision-a.revision);
}
function presenceRows(world,worldId,ids,realMs,cityMs){
 const store=world.living_world_presence;
 if(store?.version!==1||!Array.isArray(store.events)||store.events.length>128)return null;
 const seen=new Set(),out=[];
 for(const raw of store.events){
  if(!raw||raw.worldId!==worldId||raw.type!=="public_co_presence"||!key(raw.id)||!raw.id.startsWith("presence-")||seen.has(raw.id)||
   !ordinary.has(raw.locationId)||!time(raw.cityMs)||raw.cityMs>cityMs||!validAt(raw.recordedAt,realMs)||
   !Array.isArray(raw.participantIds)||raw.participantIds.length<2||raw.participantIds.length>4||
   new Set(raw.participantIds).size!==raw.participantIds.length||!raw.participantIds.every(id=>ids.has(id))||
   !Array.isArray(raw.knownBy)||raw.knownBy.length!==raw.participantIds.length||!raw.participantIds.every(id=>raw.knownBy.includes(id)))continue;
  seen.add(raw.id);
  out.push({id:raw.id,type:raw.type,locationId:raw.locationId,participantIds:[...raw.participantIds],cityMs:raw.cityMs,recordedAt:iso(date(raw.recordedAt))});
 }
 return out.sort((a,b)=>date(b.recordedAt)-date(a.recordedAt)||a.id.localeCompare(b.id));
}
function planningRows(report,summary,ids,realMs,cityMs){
 if(!summary||report.cityMs>cityMs||!Array.isArray(report.plans)||report.plans.length!==summary.residents||report.plans.length>100)return null;
 const seen=new Set(),out=[];
 for(const p of report.plans){
  if(!p||!ids.has(p.actorId)||seen.has(p.actorId)||!planCodes.has(p.status))return null;
  seen.add(p.actorId);
  const item={actorId:p.actorId,status:p.status,kind:"plan",source:"resident_planner",cityMs:report.cityMs,recordedAt:summary.sourceCheckpointAt};
  if(p.status==="ready"){
   const fromId=publicId(p.fromId),nextId=publicId(p.nextId),destinationId=publicId(p.destinationId);
   if(!fromId||!nextId||!destinationId||fromId===nextId||!time(p.estimatedArrivalAt)||p.estimatedArrivalAt<report.cityMs||!validAt(p.observedAt,realMs))return null;
   Object.assign(item,{fromId,nextId,destinationId,estimatedArrivalAt:p.estimatedArrivalAt});
  }
  out.push(item);
 }
 if(out.filter(p=>p.status==="ready").length!==summary.planned||out.filter(p=>p.status==="at_destination").length!==summary.atDestination)return null;
 return out;
}

// The operator sees recorded numeric signals, not guessed initial values or
// private free-text narratives. Goal provenance is separate from its content.
function residentState(world,actorId,realMs,cityMs,blocked){
 const raw=world.living_world_resident_needs?.[actorId],person=world.per_character?.[actorId];
 const valid=raw?.version===1&&time(raw.updatedAt)&&raw.updatedAt<=cityMs&&["rest","recreation","social"].every(k=>typeof raw[k]==="number"&&Number.isFinite(raw[k])&&raw[k]>=0&&raw[k]<=100);
 const needs=valid?{energy:Math.round((100-raw.rest)*100)/100,rest:raw.rest,recreation:raw.recreation,social:raw.social,cityMs:raw.updatedAt}:null;
 const goalRecorded=typeof person?.current_goal==="string"&&Boolean(person.current_goal.trim());
 const goalSource=["background","dialogue"].includes(person?.living_world_goal_source)?person.living_world_goal_source:null;
 const publicGoalLabels=new Set(["Вернуться к обсуждённому вопросу","Завершить текущие дела","Немного отдохнуть","Поддерживать общение"]);
 const goal=goalRecorded?{label:goalSource==="dialogue"&&publicGoalLabels.has(person.current_goal)?person.current_goal:null,source:goalSource,changedAt:validAt(person.living_world_goal_changed_at,realMs)?iso(date(person.living_world_goal_changed_at)):null}:null;
 const habits=summarizeLeisureHabits(person?.living_world_leisure_habits,cityMs);
 return {status:blocked?"paused":!needs&&!goal&&!habits.length?"unknown":needs&&cityMs-needs.cityMs>24*3600000?"stale":"snapshot_available",needs,goal,habits};
}

// Build a bounded personal history only from the already validated projection.
 // Server and game timestamps are intentionally kept in different groups.
export function projectResidentHistory(resident,movement,presence,invitations){
 const id=resident.actorId,server=[],city=[];
 for(const e of movement)if(e.actorId===id)server.push({kind:"movement",...e});
 for(const e of presence)if(e.participantIds.includes(id))server.push({kind:"presence",...e});
 const g=resident.personalState?.goal;
 if(g?.changedAt)server.push({kind:"goal",id:"goal-"+id,recordedAt:g.changedAt,label:g.label,source:g.source});
 for(const e of invitations)if(e.hostId===id||e.guestId===id){
  city.push({kind:"invitation_created",id:e.id+"-created",cityAt:e.createdAt,hostId:e.hostId,guestId:e.guestId,locationId:e.locationId});
  if(e.resolvedAt)city.push({kind:"invitation_resolved",id:e.id+"-resolved",cityAt:e.resolvedAt,hostId:e.hostId,guestId:e.guestId,locationId:e.locationId,decision:e.decision});
 }
 const order=field=>(a,b)=>date(b[field])-date(a[field])||a.id.localeCompare(b.id);
 return {server:server.sort(order("recordedAt")).slice(0,40),city:city.sort(order("cityAt")).slice(0,40),completeHistory:false};
}

export function projectLivingWorldOperator({worldId,world,roster,occupiedIds,realMs,cityMs,lastSimulatedAt,paused,planningEnabled,executionEnabled,participationFlags=null,publicInvitationsEnabled=false}={}){
 // Fail closed on missing occupancy/feature-state information, incomplete roster
 // or invalid snapshots. A future endpoint must provide these from trusted state.
 if(!key(worldId)||!world||typeof world!=="object"||Array.isArray(world)||!Array.isArray(roster)||roster.length>100||
  !Array.isArray(occupiedIds)||occupiedIds.length>100||!occupiedIds.every(key)||!time(realMs)||!time(cityMs)||
  typeof paused!=="boolean"||typeof planningEnabled!=="boolean"||typeof executionEnabled!=="boolean")return unknown();
 const ids=new Map();
 for(const p of roster){
  if(!p||!key(String(p.id??""))||!age(p.age)||String(p.name??"").trim().toLocaleLowerCase("ru-RU")==="макс")continue;
  const id=String(p.id);
  if(ids.has(id))return unknown();
  ids.set(id,typeof p.name==="string"&&p.name.trim()?p.name.trim().slice(0,80):"Житель");
 }
 const blocked=new Set(occupiedIds),pending=cityClockPending(world),suspended=paused||pending;
 const report=world.living_world_plan;
 const planSummary=suspended?null:readLivePlanningSummary(report,{worldId,lastSimulatedAt,cityClock:world.city_clock,realMs,enabled:planningEnabled});
 const plans=planningRows(report,planSummary,ids,realMs,cityMs);
 const execution=world.living_world_execution;
 const executionSummary=readLiveExecutionSummary(world);
 const events=executionSummary?executionEvents(execution,worldId,ids,realMs,cityMs):[];
 const checkpoint=readPublicCheckpointSummary(world,worldId);
 const presence=presenceRows(world,worldId,ids,realMs,cityMs);
 const clock=readCityClock(world.city_clock);
 const residents=[...ids].map(([actorId,name])=>{
  const trip=executionSummary&&Object.hasOwn(execution.journeys,actorId)?execution.journeys[actorId]:null;
  const transit=Boolean(executionEnabled&&!suspended&&!blocked.has(actorId)&&trip&&tripKey(trip.id)&&ordinary.has(trip.fromId)&&ordinary.has(trip.toId)&&
   time(trip.departRealMs)&&trip.departRealMs<=realMs&&realMs-trip.departRealMs<=45*60000&&
   time(trip.departCityMs)&&trip.departCityMs<=cityMs&&trip.clockRevision===(readCityClock(world.city_clock)?.revision??null)&&validAt(trip.legacyCheckpoint,realMs)&&date(trip.legacyCheckpoint)===date(lastSimulatedAt)&&isLiveResidentInTransit(world,actorId)&&events.some(e=>e.type==="depart"&&e.actorId===actorId&&e.tripId===trip.id&&e.fromId===trip.fromId&&e.toId===trip.toId));
  const position=transit?null:projectWorldLocation({world_state:world},actorId,new Date(realMs),suspended||blocked.has(actorId)||Boolean(trip));
  // These are diagnostic evidence codes, not a promise that a meeting can open.
  // Never expose private location, dialogue or an inferred resident intention.
  const reason=transit?"in_transit":pending?"clock_pending":paused?"world_busy":blocked.has(actorId)?"presence_unconfirmed":trip?"journey_unconfirmed":position?"public_position_confirmed":"position_unknown";
  return {actorId,name,status:transit?"in_transit":position?"observed":"unknown",
   locationId:position?.locationId??null,observedAt:position?.observedAt??null,availabilityReason:reason,
   lastKnownPublicPosition:readLastKnownPublicPosition(world.per_character?.[actorId],new Date(realMs)),
   personalState:residentState(world,actorId,realMs,cityMs,suspended||blocked.has(actorId)),
   ...(isResidentOriginPosition(world,worldId,actorId,position)?{positionSource:"author_initialization"}:{}),
   trip:transit?{id:trip.id,fromId:trip.fromId,toId:trip.toId,departCityMs:trip.departCityMs,departRealMs:trip.departRealMs}:null};
 });
 const invitations=projectPublicInvitations(world.living_world_public_invitations,roster,new Date(cityMs),publicInvitationsEnabled);
 for(const resident of residents)resident.history=projectResidentHistory(resident,events,presence??[],invitations.items);
 const modules=[
  {id:"decision_engine",status:"unknown"},
  {id:"resident_planner",status:!planningEnabled?"disabled":suspended?"paused":plans?"snapshot_available":"unknown",lastRecordedAt:plans?planSummary.sourceCheckpointAt:null},
  {id:"movement_executor",status:!executionEnabled?"disabled":suspended?"paused":executionSummary?"snapshot_available":"unknown",lastRecordedAt:validAt(executionSummary?.lastCommittedAt,realMs)?iso(date(executionSummary.lastCommittedAt)):null},
  {id:"activity_journal",status:executionSummary||presence!==null?"snapshot_available":"unknown"},
  {id:"world_clock",status:pending?"paused":clock?"snapshot_available":"unknown"},
  {id:"checkpoints",status:checkpoint&&validAt(checkpoint.lastSavedAt,realMs)?"snapshot_available":"unknown",lastRecordedAt:checkpoint&&validAt(checkpoint.lastSavedAt,realMs)?checkpoint.lastSavedAt:null},
  ...unknownModules.map(id=>({id,status:"unknown"})),
  ...["participation_read","participation_bootstrap","participation_write","participation_ui","participation_initiative","departed_movement"].filter(id=>typeof participationFlags?.[id]==="boolean").map(id=>({id,status:participationFlags[id]?"configured":"disabled"}))
 ];
 return {status:"snapshot",serverMs:realMs,cityMs,lastSimulatedAt:validAt(lastSimulatedAt,realMs)?iso(date(lastSimulatedAt)):null,
  summary:{residents:residents.length,observed:residents.filter(r=>r.status==="observed").length,inTransit:residents.filter(r=>r.status==="in_transit").length,unknown:residents.filter(r=>r.status==="unknown").length},
  residents,planning:{status:!planningEnabled?"disabled":suspended?"paused":plans?"snapshot_available":"unknown",items:plans??[]},
  movement:{status:executionSummary?"snapshot_available":"unknown",items:events,retentionLimit:128,completeHistory:false,unlinkedCancellations:events.filter(e=>e.type==="cancel_journey").length},
  invitations,
  presence:{status:presence===null?"unknown":"snapshot_available",items:presence??[],retentionLimit:128,completeHistory:false},
  // Cancellation is an operational outcome, not automatically a software error.
  errors:{status:"unknown",items:[],completeHistory:false},modules};
}
