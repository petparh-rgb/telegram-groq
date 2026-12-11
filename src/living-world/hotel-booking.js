import {chooseSofiaRomanticOpening} from "../sofia-romantic-initiative.js";
import {randomUUID} from "node:crypto";
import {getCityLocation,HOTEL_LOBBY_ID,HOTEL_ROOM_ID} from "../city-navigation.js";

const key=v=>typeof v==="string"&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const adult=p=>key(p?.id)&&/^\d{1,3}$/.test(String(p.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120&&String(p.name??"").trim().toLocaleLowerCase("ru-RU")!=="макс";
const MIN=60_000, HOLD=360*MIN, STAY=60*MIN;
const ROOM_LABEL=getCityLocation(HOTEL_ROOM_ID).name;
const LOBBY_LABEL=getCityLocation(HOTEL_LOBBY_ID).name;
const participants=r=>[r.hostId,r.guestId];
const endStates=new Set(["declined","cancelled","expired","checked_out"]);
const validRow=r=>r?.version===1&&key(r.id)&&key(r.hostId)&&key(r.guestId)&&r.hostId!==r.guestId&&
 r.roomId===HOTEL_ROOM_ID&&time(r.createdAt)&&time(r.expiresAt)&&r.expiresAt-r.createdAt===HOLD&&
 Number.isSafeInteger(r.revision)&&r.revision>=0&&r.revision<Number.MAX_SAFE_INTEGER&&
 ["pending","accepted","occupied",...endStates].includes(r.status)&&
 (r.acceptedAt===null||time(r.acceptedAt)&&r.createdAt<r.acceptedAt&&r.acceptedAt<r.expiresAt)&&
 (!["accepted","occupied","checked_out"].includes(r.status)||r.acceptedAt!==null)&&
 (r.checkedInAt===null||r.acceptedAt!==null&&time(r.checkedInAt)&&r.acceptedAt<r.checkedInAt&&r.checkedInAt<r.expiresAt)&&
 (!["occupied","checked_out"].includes(r.status)||r.checkedInAt!==null);

// No HTTP or model output is authoritative. The caller must pass the world/roster
// loaded under the existing world-state lock, and the actor from the particular
// resident's authenticated (server-owned) decision context, never the action body.
export function changeHotelBooking({world,worldId,actorId,action,roster,cityMs,realMs,newId=randomUUID}={}){
 const fail=reason=>({ok:false,reason,world});
 if(!world||typeof worldId!=="string"||!worldId||!time(cityMs)||!time(realMs)||!key(actorId)||
    !Array.isArray(roster)||!action||typeof action!=="object"||Array.isArray(action))return fail("invalid");
 const old=world.living_world_hotel_booking;
 if(old!=null&&(!validRow(old)||old.worldId!==worldId||old.createdAt>cityMs||
    old.acceptedAt>cityMs||old.checkedInAt>cityMs))return fail("invalid_booking");
 const person=id=>Object.hasOwn(world.per_character??{},id)?world.per_character[id]:null;
 const eligible=id=>roster.some(p=>adult(p)&&p.id===id)&&!person(id)?.living_world_vacation_id;
 const done=(booking,people=world.per_character)=>({ok:true,world:{...world,living_world_hotel_booking:booking,per_character:people}});
 if(action.type==="propose"){
  if(Object.keys(action).length!==2||!key(action.guestId)||action.guestId===actorId||
    !eligible(actorId)||!eligible(action.guestId))return fail("participant");
  if(old&&(old.status==="occupied"||(!endStates.has(old.status)&&old.expiresAt>cityMs)))return fail("room_taken");
  const id=newId();
  if(!key(id)||id===old?.id||!time(cityMs+HOLD))return fail("invalid");
  return done({version:1,worldId,id,roomId:HOTEL_ROOM_ID,hostId:actorId,guestId:action.guestId,
   createdAt:cityMs,expiresAt:cityMs+HOLD,acceptedAt:null,checkedInAt:null,status:"pending",revision:0});
 }
 if(!old||Object.keys(action).length!==3||action.id!==old.id||action.revision!==old.revision||
    !participants(old).includes(actorId))return fail("grant");
 // Leaving is never gated on a current consent, age, or expiry record.
 if(action.type==="leave"){
  if(old.status!=="occupied"||person(actorId)?.hotel_booking_id!==old.id||person(actorId)?.private_zone_id!==HOTEL_ROOM_ID)return fail("not_inside");
  return releaseHotelRoom(world,old,realMs);
 }
 if(old.expiresAt<=cityMs)return fail("expired");
 if(action.type==="cancel"){
  if(!["pending","accepted"].includes(old.status))return fail("closed");
  return done({...old,status:"cancelled",revision:old.revision+1});
 }
 if(action.type==="accept"||action.type==="decline"){
  if(actorId!==old.guestId||old.status!=="pending"||old.createdAt>=cityMs||
     !participants(old).every(eligible))return fail("decision");
  return done({...old,status:action.type==="accept"?"accepted":"declined",acceptedAt:action.type==="accept"?cityMs:null,revision:old.revision+1});
 }
 if(action.type!=="check_in"||old.status!=="accepted"||old.acceptedAt>=cityMs||
    !participants(old).every(eligible))return fail("not_accepted");
 // Require the executor's own arrival entry, not a calendar item, a legacy AI
 // position report, a stale anchor, a public rumor, or client-supplied location.
 const people={...world.per_character};
 for(const id of participants(old)){
  const p=person(id),observed=Date.parse(p?.public_location_at??"");
  const lastArrival=world.living_world_execution?.journal?.findLast?.(e=>e.actorId===id);
  if(p?.public_location_id!==HOTEL_LOBBY_ID||p.private_zone_id||p.shared_home_at||p.living_world_trip_id||
     world.living_world_execution?.journeys?.[id]||!Number.isFinite(observed)||observed>realMs||realMs-observed>30*MIN||
     lastArrival?.worldId!==worldId||lastArrival?.type!=="arrive"||lastArrival?.locationId!==HOTEL_LOBBY_ID||
     lastArrival?.recordedAt!==p.public_location_at||!time(lastArrival.cityMs)||lastArrival.cityMs<old.acceptedAt||lastArrival.cityMs>cityMs)
     return fail("arrival_required");
 }
 const date=new Date(realMs).toISOString();
 for(const id of participants(old))people[id]={...people[id],location:ROOM_LABEL,current_activity:"Частная встреча",
   public_location_id:null,public_location_at:null,public_movement:null,private_zone_id:HOTEL_ROOM_ID,private_zone_at:date,hotel_booking_id:old.id};
 // Combined world-state write consumes the one-use grant AND moves both actors.
 // No story event, encounter, relationship or public log is generated here.
 return done({...old,status:"occupied",checkedInAt:cityMs,revision:old.revision+1},people);
}

function releaseHotelRoom(world,booking,realMs){
 const people={...world.per_character},at=new Date(realMs).toISOString();
 for(const id of participants(booking)){
  const p=people[id];
  if(p?.hotel_booking_id!==booking.id||p.private_zone_id!==HOTEL_ROOM_ID)continue;
  const {hotel_booking_id,...rest}=p;
  people[id]={...rest,location:LOBBY_LABEL,current_activity:"В лобби",public_location_id:HOTEL_LOBBY_ID,
    public_location_at:at,public_movement:null,private_zone_id:null,private_zone_at:null,
    living_world_last_public_position:{locationId:HOTEL_LOBBY_ID,observedAt:at}};
 }
 return {ok:true,world:{...world,per_character:people,living_world_hotel_booking:{...booking,status:"checked_out",revision:booking.revision+1}}};
}

export function expireHotelBooking({world,worldId,cityMs,realMs}={}){
 const r=world?.living_world_hotel_booking;
 if(!validRow(r)||r.worldId!==worldId||!time(cityMs)||!time(realMs)||cityMs<deadline(r)||endStates.has(r.status))return world;
 if(r.status==="occupied")return releaseHotelRoom(world,r,realMs).world;
 return {...world,living_world_hotel_booking:{...r,status:"expired",revision:r.revision+1}};
}

// A background answer may suggest only the actor/action advertised for that
// checkpoint. No model output can assert an arrival, check-in or intimate act.
const deadline=r=>r.status==="occupied"?Math.min(r.expiresAt,r.checkedInAt+STAY):r.expiresAt;
const live=new Set(["pending","accepted","occupied"]);
const rest=/устал|измотан|нездоров|приболел|не хочет общаться|хочет побыть одн/iu;
const blocked=(world,id)=>Boolean(world.per_character?.[id]?.living_world_home_rest||world.per_character?.[id]?.living_world_vacation_id||rest.test(String(world.per_character?.[id]?.current_mood||"")));
const forWorld=(world,worldId)=>{const r=world?.living_world_hotel_booking;return validRow(r)&&r.worldId===worldId?r:null;};
export function hotelDecisionContext({world,worldId,opening,roster,occupiedIds=[],cityMs}){
 const r=forWorld(world,worldId),people=id=>roster?.some(c=>c.id===id&&adult(c))&&!occupiedIds.includes(id)&&!blocked(world,id);
 if(r?.status==="pending"&&r.createdAt+10*MIN<=cityMs&&cityMs<r.expiresAt&&participants(r).every(people)){
  return {actorId:r.guestId,hostId:r.hostId,bookingId:r.id,revision:r.revision,actions:["accept","decline"]};
 }
 if(r?.status==="occupied"&&cityMs<deadline(r)){
  const actorId=participants(r).find(id=>people(id));
  return actorId?{actorId,bookingId:r.id,revision:r.revision,actions:["leave"]}:null;
 }
 if(r&&(live.has(r.status)||cityMs<r.expiresAt+12*60*MIN))return null;
 const actorId=opening?.initiator_id,guestId=opening?.other_id;
 if(!people(actorId)||!people(guestId)||actorId===guestId)return null;
 return {actorId,guestId,actions:["propose"]};
}

export function commitHotelDecision({world,worldId,context,proposal,roster,cityMs,realMs,newId}){
 if(!context||!proposal||typeof proposal!=="object"||Object.keys(proposal).length!==3||
    proposal.actor_id!==context.actorId||!context.actions.includes(proposal.action))return world;
 const propose=proposal.action==="propose";
 if(propose?proposal.target_id!==context.guestId:proposal.target_id!==context.bookingId)return world;
 const old=forWorld(world,worldId);
 if(propose&&old&&live.has(old.status))return world;
 if(proposal.action!=="leave"&&(blocked(world,context.actorId)||blocked(world,propose?context.guestId:old?.hostId)))return world;
 return changeHotelBooking({world,worldId,actorId:context.actorId,roster,cityMs,realMs,newId,action:propose
  ?{type:"propose",guestId:context.guestId}:{type:proposal.action,id:context.bookingId,revision:context.revision}}).world;
}
export function hotelBookingWorkDue(world,worldId,cityMs){
 const r=forWorld(world,worldId);
 return Boolean(r&&live.has(r.status)&&(deadline(r)<=cityMs||r.status==="accepted"));
}
export function hotelRouteObjective(world,worldId,id,cityMs){
 const r=forWorld(world,worldId);
 return r?.status==="accepted"&&r.acceptedAt<=cityMs&&cityMs<r.expiresAt&&!blocked(world,id)&&participants(r).includes(id)
  ?{locationId:HOTEL_LOBBY_ID,activity:"Идёт в гостиницу",meetingId:r.id,hotelAppointment:true}:null;
}
export function advanceHotelBooking({world,worldId,roster,cityMs,realMs}){
 const after=expireHotelBooking({world,worldId,cityMs,realMs}),r=forWorld(after,worldId);
 if(r?.status!=="accepted")return after;
 if(participants(r).some(id=>blocked(after,id))){
  return changeHotelBooking({world:after,worldId,roster,cityMs,realMs,actorId:r.hostId,action:{type:"cancel",id:r.id,revision:r.revision}}).world;
 }
 return changeHotelBooking({world:after,worldId,roster,cityMs,realMs,actorId:r.hostId,action:{type:"check_in",id:r.id,revision:r.revision}}).world;
}
export function hotelRoomOccupant(world,id){
 const r=world?.living_world_hotel_booking,p=world?.per_character?.[id];
 return validRow(r)&&r.status==="occupied"&&participants(r).includes(id)&&p?.hotel_booking_id===r.id&&p.private_zone_id===HOTEL_ROOM_ID;
}

export function formatOwnHotelContext({world,worldId,actorId,roster=[]}){
 const r=forWorld(world,worldId);
 if(!r||!participants(r).includes(actorId)||!["occupied","checked_out"].includes(r.status))return "";
 const other=roster.find(p=>p.id===participants(r).find(id=>id!==actorId));
 const name=String(other?.name||"").replace(/[\r\n]/g," ").trim().slice(0,80);
 return `Твоя подтверждённая частная встреча в гостинице${name?" (второй участник: "+name+")":""}, ${new Date(r.checkedInAt).toISOString()} по игровым часам. ${r.status==="occupied"?"Сейчас ты в номере. ":"Вы уже покинули номер. "}Заселение не подтверждает, что происходило дальше. Это не публичное событие.`;
}


// The location scheduler can handle Sofia's first step without a language
// provider. Mutual interest ranks whom to ask; it cannot answer for a guest.
export function sofiaHotelInitiativeDue({world,worldId,cityMs}){
 if(world?.sofia_mode!=="free_cuckold"||!time(cityMs))return false;
 const hour=new Date(cityMs).getUTCHours();
 if(hour<9||hour>=23)return false;
 const r=forWorld(world,worldId);
 return r?endStates.has(r.status)&&cityMs>=r.expiresAt+12*60*MIN:world.living_world_hotel_booking==null;
}
export function advanceSofiaHotelInitiative({world,worldId,sofiaId,roster,relationships,cityMs,realMs,newId,driverMinutes=0}){
 if(!sofiaHotelInitiativeDue({world,worldId,cityMs}))return world;
 const prior=forWorld(world,worldId);
 const busy=roster.filter(p=>{
  const s=world.per_character?.[p.id];
  return !s||prior?.status==="declined"&&prior.guestId===p.id&&cityMs<prior.expiresAt+36*60*MIN||blocked(world,p.id)||s.living_world_trip_id||s.hotel_booking_id||world.living_world_execution?.journeys?.[p.id];
 }).map(p=>p.id);
 const opening=chooseSofiaRomanticOpening({characters:roster,relationships,occupiedIds:busy,
  cooldowns:world.private_message_cooldowns,history:world.sofia_private_encounters,now:realMs,cooldownMs:60*MIN,preferDriver:true,driverMinutes});
 if(opening?.initiator_id!==sofiaId)return world;
 const context=hotelDecisionContext({world,worldId,opening,roster,cityMs,occupiedIds:busy});
 return commitHotelDecision({world,worldId,context,proposal:{action:"propose",actor_id:sofiaId,target_id:opening.other_id},
  roster,cityMs,realMs,newId});
}


export function projectSofiaHotelVisit({world,worldId,sofiaId,roster,cityMs}){
 const r=forWorld(world,worldId);
 if(!r||!time(cityMs)||!participants(r).includes(sofiaId)||!["occupied","checked_out"].includes(r.status)||r.checkedInAt>cityMs)return [];
 const other=roster.find(p=>adult(p)&&p.id===participants(r).find(id=>id!==sofiaId));
 const name=String(other?.name||"").replace(/[\r\n]+/g," ").trim().slice(0,80);
 if(!name)return [];
 const at=new Date(r.checkedInAt).toISOString();
 return [{kind:"sofia_private_encounter",locationName:"Гостиница · Номер",partnerCount:1,partners:[name],
  intimacyConfirmed:false,closed:r.status==="checked_out",startsAt:at,endsAt:null,lastSeenAt:at}];
}
