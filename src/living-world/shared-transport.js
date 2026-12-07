// Shared rides are agreements, not presence. Only the trusted movement
// adapter can dispatch/complete them under the same world lock as wallets.
import {createHash} from "node:crypto";
import {transportRoute,validTransportRoute,taxiFare,isTransportStop} from "./transport-route.js";
import {readAssetRegistry,planOwnedCarRoute,recordConfirmedCarTrip} from "./property-assets.js";
import {debitTaxiFare} from "./city-economy.js";
import {projectWorldLocation} from "../city-world-location.js";
const H=3600000,MAX=240;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const max=c=>["макс","max"].includes(String(c?.name??"").trim().toLocaleLowerCase("ru-RU"));
const participants=r=>r.passengerId?[r.ownerId,r.passengerId]:[r.ownerId];
const active=r=>["offered","accepted","in_transit"].includes(r.status);
function read(previous,w,cityMs,realMs){
 if(previous==null)return [];
 if(previous.version!==1||previous.worldId!==w||!Array.isArray(previous.rides)||previous.rides.length>MAX)return null;
 const seen=new Set(),sources=new Set(),busy=new Set(),cars=new Set(),out=[];
 for(const r of previous.rides){
  if(!r||!key(r.ownerId)||!["car","taxi"].includes(r.mode)||r.mode==="car"&&(!key(r.passengerId)||r.passengerId===r.ownerId||!hex(r.assetId))||r.mode==="taxi"&&(r.passengerId!==null||r.assetId!==null)||!isTransportStop(r.fromId)||!isTransportStop(r.toId)||r.fromId===r.toId||typeof r.source!=="string"||r.source.length>300||!r.source.startsWith("worldlife:"+w+":")||sources.has(r.source)||r.id!==hash(w,r.source,r.ownerId)||seen.has(r.id)||!time(r.createdCityAt)||r.createdCityAt>cityMs||!time(r.createdRealAt)||r.createdRealAt>realMs||r.expiresAt!==r.createdCityAt+2*H||!time(r.expiresAt)||!["offered","accepted","declined","cancelled","in_transit","arrived"].includes(r.status))return null;
  if(r.mode==="taxi"&&(!Number.isInteger(r.maxFare)||r.maxFare<230||r.maxFare>1110||["offered","declined"].includes(r.status)))return null;
  if(r.mode==="car"&&r.maxFare!==0)return null;
  const dispatched=["in_transit","arrived"].includes(r.status);
  if(dispatched){
   if(!time(r.departCityAt)||r.departCityAt<r.createdCityAt||r.departCityAt>=r.expiresAt||r.departCityAt>cityMs||!time(r.departRealAt)||r.departRealAt<=r.createdRealAt||r.departRealAt>realMs||!validTransportRoute(r.route,r.fromId,r.toId,r.departCityAt)||r.earliestArrivalAt!==r.departCityAt+(r.route.length-1)*5*60000||r.mode==="taxi"&&(!hex(r.receiptId)||r.fare!==taxiFare(r.route.length-1)||r.fare>r.maxFare)||r.mode==="car"&&(r.receiptId!==null||r.fare!==0))return null;
   if(r.status==="arrived"&&(!time(r.arrivedCityAt)||r.arrivedCityAt<r.earliestArrivalAt||r.arrivedCityAt>cityMs||!time(r.arrivedRealAt)||r.arrivedRealAt<=r.departRealAt||r.arrivedRealAt>realMs))return null;
  }else if(r.route!==undefined||r.receiptId!==undefined)return null;
  if(r.responseSource!==undefined){if(typeof r.responseSource!=="string"||r.responseSource.length>300||!r.responseSource.startsWith("worldlife:"+w+":")||sources.has(r.responseSource)||r.responseSource===r.source||!time(r.responseRealAt)||r.responseRealAt<=r.createdRealAt||r.responseRealAt>realMs)return null;sources.add(r.responseSource);}
  if(r.cancelSource!==undefined){if(r.status!=="cancelled"||typeof r.cancelSource!=="string"||r.cancelSource.length>300||!r.cancelSource.startsWith("worldlife:"+w+":")||sources.has(r.cancelSource)||r.cancelSource===r.source)return null;sources.add(r.cancelSource);}
  if(r.status==="cancelled"&&!r.cancelSource)return null;
  if(r.mode==="car"&&["accepted","declined","in_transit","arrived"].includes(r.status)&&!r.responseSource)return null;
  if(active(r)&&(r.status==="in_transit"||cityMs<r.expiresAt)){
   for(const id of participants(r)){if(busy.has(id))return null;busy.add(id);}
   if(r.assetId){if(cars.has(r.assetId))return null;cars.add(r.assetId);}
  }
  seen.add(r.id);sources.add(r.source);out.push(structuredClone(r));
 }
 return out;
}
const wrap=(worldId,rides)=>({version:1,worldId,rides});
const freshPosition=(positions,id,at)=>{
 const p=positions?.[id];
 return p&&isTransportStop(p.locationId)&&time(p.realAt)&&p.realAt<=at&&at-p.realAt<=30*60000?p.locationId:null;
};
export function transportPositions(world,characters,realMs){
 const out={};
 for(const c of (Array.isArray(characters)?characters:[]).filter(adult)){
  const id=String(c.id),p=projectWorldLocation({world_state:world},id,new Date(realMs));
  if(p&&isTransportStop(p.locationId))out[id]={locationId:p.locationId,realAt:Date.parse(p.observedAt)};
 }
 return out;
}
export function readTransportInbox({previous,worldId,actorId,cityMs,realMs}={}){
 if(!key(worldId)||!key(actorId)||!time(cityMs)||!time(realMs))return [];
 return (read(previous,worldId,cityMs,realMs)||[]).filter(r=>participants(r).includes(actorId)).map(r=>({...r,displayStatus:active(r)&&r.status!=="in_transit"&&cityMs>=r.expiresAt?"expired":r.status})).slice(-20);
}
// For authenticated player actions or validated resident events. Source is a
// server-generated idempotency key; position evidence cannot come from client.
export function applyTransportAction({previous,commerce,worldId,characters,actorId,cityMs,realMs,action,source,positions,conditionsEnabled=false}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!key(worldId)||!key(actorId)||!time(cityMs)||!time(realMs)||!time(cityMs+2*H)||!Array.isArray(characters)||!action||typeof source!=="string"||source.length>300||!source.startsWith("worldlife:"+worldId+":"))return fail("invalid_action");
 const roster=new Map(characters.filter(adult).map(c=>[String(c.id),c])),rows=read(previous,worldId,cityMs,realMs);
 if(!roster.has(actorId)||!rows||rows.some(r=>r.source===source||r.responseSource===source||r.cancelSource===source))return fail("invalid_state_or_replay");
 if(["offer_car","book_taxi"].includes(action.kind)){
  if(rows.length>=MAX)return fail("ride_limit");
  const mode=action.kind==="offer_car"?"car":"taxi",passengerId=mode==="car"?action.passenger_id:null,assetId=mode==="car"?action.asset_id:null;
  if(mode==="car"&&(!roster.has(passengerId)||actorId===passengerId||!hex(assetId)))return fail("invalid_passenger");
  const ids=passengerId?[actorId,passengerId]:[actorId];
  if(rows.some(r=>active(r)&&(r.status==="in_transit"||cityMs<r.expiresAt)&&(participants(r).some(id=>ids.includes(id))||assetId&&r.assetId===assetId)))return fail("participant_busy");
  const fromId=action.from_id,toId=action.to_id;
  if(freshPosition(positions,actorId,realMs)!==fromId)return fail("origin_unconfirmed");
  const q=transportRoute({worldId,fromId,toId,cityMs,conditionsEnabled});
  if(!q)return fail("route_unavailable");
  if(mode==="car"&&(!readAssetRegistry(commerce,worldId,cityMs,realMs)||!planOwnedCarRoute(commerce,{actorId,assetId,fromId,toId,cityMs})))return fail("car_unavailable");
  const maxFare=mode==="taxi"?action.max_fare:0;
  if(mode==="taxi"&&(!Number.isInteger(maxFare)||maxFare<q.fare||maxFare>1110))return fail("fare_not_authorized");
  rows.push({id:hash(worldId,source,actorId),source,mode,ownerId:actorId,passengerId,assetId,fromId,toId,maxFare,createdCityAt:cityMs,createdRealAt:realMs,expiresAt:cityMs+2*H,status:mode==="car"?"offered":"accepted"});
 }else{
  const r=rows.find(r=>r.id===action.ride_id&&cityMs<r.expiresAt);
  if(!r||realMs<=r.createdRealAt)return fail("ride_unavailable");
  if(["accept","decline"].includes(action.kind)){
   if(r.mode!=="car"||r.status!=="offered"||r.passengerId!==actorId)return fail("not_passenger");
   r.status=action.kind==="accept"?"accepted":"declined";r.responseSource=source;r.responseRealAt=realMs;
  }else if(action.kind==="cancel"){
   if(r.ownerId!==actorId||!["offered","accepted"].includes(r.status))return fail("cannot_cancel");
   r.status="cancelled";r.cancelSource=source;
  }else return fail("unknown_action");
 }
 return {ok:true,state:wrap(worldId,rows)};
}
export function dispatchTransportRide({previous,economy,commerce,worldId,characters,rideId,cityMs,realMs,positions,conditionsEnabled=false,unavailableIds=[]}={}){
 const fail=reason=>({ok:false,reason,state:previous,economy,commerce});
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!Array.isArray(characters)||!Array.isArray(unavailableIds))return fail("invalid_dispatch");
 const rows=read(previous,worldId,cityMs,realMs),r=rows?.find(r=>r.id===rideId&&r.status==="accepted");
 if(!r||cityMs>=r.expiresAt||realMs<=(r.responseRealAt??r.createdRealAt)||participants(r).some(id=>unavailableIds.includes(id)||freshPosition(positions,id,realMs)!==r.fromId||characters.filter(c=>adult(c)&&String(c.id)===id).length!==1))return fail("participants_unavailable");
 const q=transportRoute({worldId,fromId:r.fromId,toId:r.toId,cityMs,conditionsEnabled});
 if(!q)return fail("route_unavailable");
 let payment=null;
 if(r.mode==="car"){
  if(!readAssetRegistry(commerce,worldId,cityMs,realMs)||!planOwnedCarRoute(commerce,{actorId:r.ownerId,assetId:r.assetId,fromId:r.fromId,toId:r.toId,cityMs}))return fail("car_unavailable");
 }else{
  if(q.fare>r.maxFare)return fail("fare_changed");
  payment=debitTaxiFare({previous:economy,characters,worldId,payerId:r.ownerId,rideId:r.id,route:q.route,cityMs,realMs});
  if(!payment.ok)return fail(payment.reason);
 }
 Object.assign(r,{status:"in_transit",route:q.route,departCityAt:cityMs,departRealAt:realMs,earliestArrivalAt:q.earliestArrivalAt,fare:r.mode==="taxi"?q.fare:0,receiptId:payment?.receipt.id??null});
 return {ok:true,state:wrap(worldId,rows),economy:payment?.state??economy,commerce,ride:structuredClone(r)};
}
// Caller must supply fresh confirmed arrival observations for all parties.
// This function never teleports them or writes positions on its own.
export function completeTransportRide({previous,economy,commerce,worldId,rideId,cityMs,realMs,positions}={}){
 const fail=reason=>({ok:false,reason,state:previous,economy,commerce});
 if(!key(worldId)||!time(cityMs)||!time(realMs))return fail("invalid_arrival");
 const rows=read(previous,worldId,cityMs,realMs),r=rows?.find(r=>r.id===rideId&&r.status==="in_transit");
 if(!r||cityMs<r.earliestArrivalAt||realMs<=r.departRealAt||participants(r).some(id=>freshPosition(positions,id,realMs)!==r.toId||positions[id].realAt<=r.departRealAt))return fail("arrival_unconfirmed");
 let nextCommerce=commerce;
 if(r.mode==="car"){
  const driven=recordConfirmedCarTrip(commerce,{actorId:r.ownerId,assetId:r.assetId,fromId:r.fromId,toId:r.toId,route:r.route,departCityAt:r.departCityAt,arriveCityAt:cityMs,realAt:realMs,source:"worldlife:"+worldId+":shared-car:"+r.id});
  if(!driven.ok)return fail(driven.reason);
  nextCommerce=driven.state;
 }
 Object.assign(r,{status:"arrived",arrivedCityAt:cityMs,arrivedRealAt:realMs});
 return {ok:true,state:wrap(worldId,rows),economy,commerce:nextCommerce,ride:structuredClone(r)};
}
export function readResidentTransportHints({previous,worldId,characters,cityMs,realMs,occupiedIds=[]}={}){
 if(!Array.isArray(characters)||!Array.isArray(occupiedIds))return {};
 const out={};for(const c of characters.filter(adult).filter(c=>!max(c)).slice(0,100)){
  const id=String(c.id);if(occupiedIds.includes(id))continue;
  const rides=readTransportInbox({previous,worldId,actorId:id,cityMs,realMs});if(rides.length)out[id]=rides.slice(-6);
 }
 return out;
}
export function advanceResidentTransport({previous,commerce,worldId,characters,cityMs,realMs,realStart,occupiedIds=[],proposals,savedRows,runKey,eventCityAt,world,conditionsEnabled=false}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!time(realStart)||realStart>realMs||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 let state=previous;
 const roster=new Set(characters.filter(adult).filter(c=>!max(c)).map(c=>String(c.id))),players=new Set(characters.filter(adult).filter(max).map(c=>String(c.id))),blocked=new Set(occupiedIds.map(String));
 const events=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")?savedRows.slice(0,24):[];
 for(const p of (Array.isArray(proposals)?proposals:[]).slice(0,4)){
  if(!roster.has(p?.actor_id)||blocked.has(p.actor_id)||typeof p.event_description!=="string"||!["offer_car","book_taxi","accept","decline","cancel"].includes(p.kind))continue;
  const old=read(previous,worldId,cityMs,realMs);
  if(!old)break;
  const related=old.find(r=>r.id===p.ride_id);
  const parties=p.kind==="offer_car"?[p.actor_id,p.passenger_id]:["accept","decline"].includes(p.kind)&&related?participants(related):[p.actor_id];
  if(parties.some(id=>!roster.has(id)&&!players.has(id)||roster.has(id)&&blocked.has(id)))continue;
  // NPC can issue or respond to a player-facing invitation, but its event
  // must be private to the NPC; it must not claim any player action.
  const ids=parties.filter(id=>!players.has(id));
  const same=xs=>Array.isArray(xs)&&xs.length===ids.length&&[...xs].sort().every((v,i)=>v===[...ids].sort()[i]);
  const m=events.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&typeof e.event_key==="string"&&e.event_key.startsWith(runKey+":event:")&&e.description===p.event_description.trim()&&same(e.participant_ids)&&same(e.known_by)&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realMs);
  if(m.length!==1)continue;
  const at=Date.parse(m[0].occurred_at),ct=typeof eventCityAt==="function"?eventCityAt(at):NaN;
  if(!time(ct)||ct>cityMs||related&&at<=related.createdRealAt)continue;
  // Validate against tick horizon; require evidence for origin at event time.
  const positions=transportPositions(world,characters,at);
  const result=applyTransportAction({previous:state,commerce,worldId,characters,actorId:p.actor_id,cityMs,realMs,action:p,source:m[0].event_key,positions,conditionsEnabled});
  if(result.ok)state=result.state;
 }
 return state;
}
