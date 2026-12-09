// Private fictional residences. Registered ownership is authoritative.
 // Invitations and keys are permissions, not presence or consent to other acts.
import {createHash} from "node:crypto";
import {readAssetRegistry} from "./property-assets.js";
import {readOwnerCommerce,applyCommerceAction} from "./city-inventory.js";
import {projectWorldLocation} from "../city-world-location.js";
const H=3600000,DAY=24*H,MAX=240,MAX_LOG=600;
const layouts=Object.freeze({
 apartment:Object.freeze(["hall","living_room","kitchen","bedroom","bathroom"]),
 penthouse:Object.freeze(["hall","living_room","kitchen","bedroom","bathroom","study","terrace"]),
 house:Object.freeze(["hall","living_room","kitchen","bedroom","bathroom","study","garden"])
});
const names=Object.freeze({hall:"Прихожая",living_room:"Гостиная",kitchen:"Кухня",bedroom:"Спальня",bathroom:"Ванная",study:"Кабинет",terrace:"Терраса",garden:"Сад"});
const activities=Object.freeze({cook:["kitchen"],clean:Object.keys(names),read:["living_room","study","bedroom","terrace","garden"],rest:["living_room","bedroom","terrace","garden"],work:["study","living_room"],organize:["hall","living_room","kitchen","bedroom","study"]});
const furnishingSkus=new Set(["household","book","electronics","flowers"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const max=c=>["макс","max"].includes(String(c?.name??"").trim().toLocaleLowerCase("ru-RU"));
const sourceOk=(s,w)=>typeof s==="string"&&s.length<=300&&s.startsWith("worldlife:"+w+":");
const empty=w=>({version:1,worldId:w,grants:[],presence:[],furnishings:[],activities:[],operations:[]});
function read(previous,commerce,w,cityMs,realMs){
 if(!key(w)||!time(cityMs)||!time(realMs))return null;
 const properties=commerce==null?[]:readAssetRegistry(commerce,w,cityMs,realMs)?.rows.filter(a=>a.kind==="property");
 if(!properties)return null;
 const state=previous??empty(w),byId=new Map(properties.map(p=>[p.id,p]));
 if(state.version!==1||state.worldId!==w||!["grants","presence","furnishings","activities","operations"].every(k=>Array.isArray(state[k])&&state[k].length<=(k==="operations"?MAX_LOG:MAX)))return null;
 const ops=new Map(),used=new Set();
 for(const x of state.operations){
  if(!x||!key(x.actorId)||!sourceOk(x.source,w)||x.id!==hash(w,x.actorId,x.source)||used.has(x.source)||!time(x.realAt)||x.realAt>realMs)return null;
  ops.set(x.id,x);used.add(x.source);
 }
 const hasOp=(id,actor,at)=>ops.get(id)?.actorId===actor&&ops.get(id)?.realAt===at;
 const grants=new Set(),people=new Set(),items=new Set(),liveGrants=new Set();
 for(const g of state.grants){
  const p=byId.get(g?.propertyId);
  if(!p||g.ownerId!==p.ownerId||!key(g.guestId)||g.guestId===g.ownerId||!["visit","key"].includes(g.kind)||!sourceOk(g.source,w)||g.id!==hash(w,g.propertyId,g.guestId,g.source)||grants.has(g.id)||!time(g.createdCityAt)||g.createdCityAt<p.acquiredAt||g.createdCityAt>cityMs||!time(g.createdRealAt)||g.createdRealAt>realMs||g.expiresAt!==g.createdCityAt+(g.kind==="key"?30*DAY:DAY)||!time(g.expiresAt)||!["offered","accepted","declined","revoked"].includes(g.status)||!hasOp(g.operationId,g.ownerId,g.createdRealAt))return null;
  if(g.status==="offered"){if(g.responseAt!==null||g.responseOperationId!==null)return null;}
  else if(!time(g.responseAt)||g.responseAt<=g.createdRealAt||g.responseAt>realMs||!hasOp(g.responseOperationId,g.status==="revoked"?g.ownerId:g.guestId,g.responseAt))return null;
  const pair=JSON.stringify([g.propertyId,g.guestId,g.kind]);
  if(["offered","accepted"].includes(g.status)&&cityMs<g.expiresAt){if(liveGrants.has(pair))return null;liveGrants.add(pair);}
  grants.add(g.id);
 }
 for(const x of state.presence){
  const p=byId.get(x?.propertyId);
  if(!p||!key(x.actorId)||people.has(x.actorId)||!layouts[p.sku]?.includes(x.roomId)||!time(x.cityAt)||x.cityAt<p.acquiredAt||x.cityAt>cityMs||!time(x.realAt)||x.realAt>realMs||!hasOp(x.operationId,x.actorId,x.realAt))return null;
  people.add(x.actorId);
 }
 for(const f of state.furnishings){
  const p=byId.get(f?.propertyId);
  if(!p||!hex(f.itemId)||items.has(f.itemId)||f.ownerId!==p.ownerId||!layouts[p.sku]?.includes(f.roomId)||!time(f.realAt)||f.realAt>realMs||!hasOp(f.operationId,f.ownerId,f.realAt))return null;
  items.add(f.itemId);
 }
 for(const a of state.activities){
  const p=byId.get(a?.propertyId);
  if(!p||p.ownerId!==a.actorId||!Object.hasOwn(activities,a.kind)||!activities[a.kind].includes(a.roomId)||!layouts[p.sku]?.includes(a.roomId)||!time(a.cityAt)||a.cityAt<p.acquiredAt||a.cityAt>cityMs||!time(a.realAt)||a.realAt>realMs||!hasOp(a.operationId,a.actorId,a.realAt))return null;
 }
 return {state:structuredClone(state),properties:byId};
}
function allowed(state,p,actorId,cityMs){
 return p.ownerId===actorId||state.grants.some(g=>g.propertyId===p.id&&g.guestId===actorId&&g.status==="accepted"&&cityMs<g.expiresAt);
}
export function residenceAccess({previous,commerce,worldId,actorId,propertyId,cityMs,realMs}={}){
 const x=read(previous,commerce,worldId,cityMs,realMs),p=x?.properties.get(propertyId);
 if(!p||!key(actorId))return false;
 return allowed(x.state,p,actorId,cityMs);
}
// Entry/exit/move actions belong ONLY to a trusted navigation adapter.
// confirmedDistrict is a fresh server observation, not client-supplied text.
// Return value does not change legacy city position or teleport anyone.
export function applyResidenceAction({previous,commerce,worldId,characters,actorId,cityMs,realMs,action,source,confirmedDistrict,allowNavigation=false}={}){
 const fail=reason=>({ok:false,reason,state:previous,commerce});
 if(!key(actorId)||!Array.isArray(characters)||!sourceOk(source,worldId)||!action)return fail("invalid_action");
 const x=read(previous,commerce,worldId,cityMs,realMs),roster=new Set(characters.filter(adult).map(c=>String(c.id)));
 if(!x||!roster.has(actorId)||x.state.operations.length>=MAX_LOG||x.state.operations.some(o=>o.source===source||o.actorId===actorId&&o.realAt>=realMs))return fail("invalid_state_or_replay");
 const {state,properties}=x,op={id:hash(worldId,actorId,source),actorId,source,realAt:realMs};
 const grant=state.grants.find(g=>g.id===action.grant_id),p=properties.get(grant?.propertyId??action.property_id);
 if(!p)return fail("unknown_property");
 const here=state.presence.find(v=>v.actorId===actorId),owner=p.ownerId===actorId;
 const inside=here?.propertyId===p.id&&allowed(state,p,actorId,cityMs);
 let nextCommerce=commerce;
 if(["invite","offer_key"].includes(action.kind)){
  const kind=action.kind==="invite"?"visit":"key",guestId=action.guest_id,expiresAt=cityMs+(kind==="key"?30*DAY:DAY);
  if(!owner||!roster.has(guestId)||guestId===actorId||!time(expiresAt)||state.grants.length>=MAX||state.grants.some(g=>g.propertyId===p.id&&g.guestId===guestId&&g.kind===kind&&["offered","accepted"].includes(g.status)&&cityMs<g.expiresAt))return fail("grant_unavailable");
  state.grants.push({id:hash(worldId,p.id,guestId,source),source,propertyId:p.id,ownerId:actorId,guestId,kind,createdCityAt:cityMs,createdRealAt:realMs,expiresAt,status:"offered",operationId:op.id,responseAt:null,responseOperationId:null});
 }else if(["accept","decline","revoke"].includes(action.kind)){
  if(!grant||realMs<=grant.createdRealAt||grant.responseAt!==null&&realMs<=grant.responseAt)return fail("grant_unavailable");
  if(action.kind==="revoke"){
   if(!owner||!["offered","accepted"].includes(grant.status))return fail("not_owner");
   grant.status="revoked";
  }else{
   if(grant.guestId!==actorId||grant.status!=="offered"||cityMs>=grant.expiresAt)return fail("not_invited");
   grant.status=action.kind==="accept"?"accepted":"declined";
  }
  grant.responseAt=realMs;grant.responseOperationId=op.id;
 }else if(["enter","move_room","exit"].includes(action.kind)){
  if(!allowNavigation)return fail("navigation_adapter_required");
  if(action.kind==="enter"){
   if(here||confirmedDistrict!==p.district||!allowed(state,p,actorId,cityMs)||state.presence.length>=MAX)return fail("entry_denied");
   state.presence.push({actorId,propertyId:p.id,roomId:"hall",cityAt:cityMs,realAt:realMs,operationId:op.id});
  }else if(action.kind==="exit"){
   if(here?.propertyId!==p.id)return fail("not_inside");
   state.presence=state.presence.filter(v=>v.actorId!==actorId);
  }else{
   if(!inside||!layouts[p.sku]?.includes(action.room_id)||action.room_id===here.roomId)return fail("room_unavailable");
   Object.assign(here,{roomId:action.room_id,cityAt:cityMs,realAt:realMs,operationId:op.id});
  }
 }else if(["furnish","remove_furnishing"].includes(action.kind)){
  if(!owner||!inside)return fail("not_at_own_home");
  const f=state.furnishings.find(f=>f.itemId===action.item_id);
  const items=readOwnerCommerce({previous:commerce,worldId,actorId,cityMs,realMs})?.items??[];
  const item=items.find(i=>i.id===action.item_id&&furnishingSkus.has(i.sku));
  if(!item)return fail("unowned_item");
  if(action.kind==="furnish"){
   if(f||item.placement!=="carried"||state.furnishings.length>=MAX)return fail("item_unavailable");
   const stored=applyCommerceAction({previous:commerce,worldId,characters,actorId,cityMs,realMs,action:{kind:"store",item_id:item.id},atOwnHome:true,operationSource:source,storageId:p.id});
   if(!stored.ok)return fail(stored.reason);
   nextCommerce=stored.state;state.furnishings.push({itemId:item.id,propertyId:p.id,ownerId:actorId,roomId:here.roomId,realAt:realMs,operationId:op.id});
  }else{
   if(!f||f.propertyId!==p.id||f.roomId!==here.roomId||item.placement!=="home")return fail("item_not_in_room");
   const got=applyCommerceAction({previous:commerce,worldId,characters,actorId,cityMs,realMs,action:{kind:"retrieve",item_id:item.id},atOwnHome:true,operationSource:source,storageId:p.id});
   if(!got.ok)return fail(got.reason);
   nextCommerce=got.state;state.furnishings=state.furnishings.filter(x=>x.itemId!==item.id);
  }
 }else if(action.kind==="home_activity"){
  if(!owner||!inside||!Object.hasOwn(activities,action.activity)||!activities[action.activity].includes(here.roomId)||state.activities.length>=MAX)return fail("activity_unavailable");
  state.activities.push({propertyId:p.id,actorId,roomId:here.roomId,kind:action.activity,cityAt:cityMs,realAt:realMs,operationId:op.id});
 }else return fail("unknown_action");
 state.operations.push(op);
 return {ok:true,state,commerce:nextCommerce};
}
export function readResidenceView({previous,commerce,worldId,actorId,cityMs,realMs}={}){
 const x=read(previous,commerce,worldId,cityMs,realMs);
 if(!x||!key(actorId))return null;
 const {state,properties}=x,ownedItems=readOwnerCommerce({previous:commerce,worldId,actorId,cityMs,realMs})?.items??[];
 return {homes:[...properties.values()].filter(p=>p.ownerId===actorId||allowed(state,p,actorId,cityMs)).map(p=>({id:p.id,sku:p.sku,district:p.district,owner:p.ownerId===actorId,rooms:layouts[p.sku].map(id=>({id,name:names[id]})),furnishings:p.ownerId===actorId?state.furnishings.filter(f=>f.propertyId===p.id&&ownedItems.some(i=>i.id===f.itemId&&i.placement==="home"&&i.usage?.storageId===p.id)).map(f=>({item_id:f.itemId,room_id:f.roomId})):[]})),grants:state.grants.filter(g=>g.ownerId===actorId||g.guestId===actorId).slice(-20).map(g=>({...g,displayStatus:["offered","accepted"].includes(g.status)&&cityMs>=g.expiresAt?"expired":g.status})),presence:state.presence.find(v=>v.actorId===actorId)??null,activities:state.activities.filter(a=>a.actorId===actorId).slice(-10)};
}
// Background simulation may propose invitations, keys, decisions and
// household activities. It never asserts entry, room movement or departure.
export function advanceResidentResidences({previous,commerce,worldId,characters,cityMs,realMs,realStart,occupiedIds=[],proposals,savedRows,runKey,world}={}){
 const unchanged={state:previous,commerce};
 if(!time(realStart)||realStart>realMs||!Array.isArray(characters)||!Array.isArray(occupiedIds))return unchanged;
 const initial=read(previous,commerce,worldId,cityMs,realMs);
 if(!initial)return unchanged;
 let state=previous,nextCommerce=commerce;
 const residents=new Set(characters.filter(adult).filter(c=>!max(c)).map(c=>String(c.id))),players=new Set(characters.filter(adult).filter(max).map(c=>String(c.id))),blocked=new Set(occupiedIds.map(String));
 const events=Array.isArray(savedRows)&&sourceOk(runKey,worldId)?savedRows.slice(0,24):[];
 for(const a of (Array.isArray(proposals)?proposals:[]).slice(0,4)){
  if(!residents.has(a?.actor_id)||blocked.has(a.actor_id)||typeof a.event_description!=="string"||!["invite","offer_key","accept","decline","revoke","furnish","remove_furnishing","home_activity"].includes(a.kind))continue;
  const g=initial.state.grants.find(g=>g.id===a.grant_id);
  const peer=["invite","offer_key"].includes(a.kind)?a.guest_id:g?(g.ownerId===a.actor_id?g.guestId:g.ownerId):null;
  if(peer&&(!residents.has(peer)&&!players.has(peer)||residents.has(peer)&&blocked.has(peer)))continue;
  const ids=[a.actor_id,...(peer&&!players.has(peer)?[peer]:[])].sort(),same=xs=>Array.isArray(xs)&&xs.length===ids.length&&[...xs].sort().every((v,i)=>v===ids[i]);
  const m=events.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&sourceOk(e.event_key,worldId)&&e.event_key.startsWith(runKey+":event:")&&e.description===a.event_description.trim()&&same(e.participant_ids)&&same(e.known_by)&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realMs);
  if(m.length!==1)continue;
  const at=Date.parse(m[0].occurred_at);
  if(g&&at<=g.createdRealAt)continue;
  if(["furnish","remove_furnishing","home_activity"].includes(a.kind)){
   const here=initial.state.presence.find(v=>v.actorId===a.actor_id&&v.propertyId===a.property_id);
   // No background home activity without matching trusted private marker.
   const person=world?.per_character?.[a.actor_id];
   if(!here||at<here.realAt||person?.owned_residence_id!==here.propertyId||person?.owned_residence_room_id!==here.roomId||person.public_location_id||person.living_world_trip_id||person.private_zone_id||person.shared_home_at||projectWorldLocation({world_state:world},a.actor_id,new Date(at)))continue;
  }
  const r=applyResidenceAction({previous:state,commerce:nextCommerce,worldId,characters,actorId:a.actor_id,cityMs,realMs,action:a,source:m[0].event_key});
  if(r.ok){state=r.state;nextCommerce=r.commerce;}
 }
 return {state,commerce:nextCommerce};
}
export function readResidentResidenceHints({previous,commerce,worldId,characters,cityMs,realMs,occupiedIds=[]}={}){
 if(!Array.isArray(characters)||!Array.isArray(occupiedIds))return {};
 const out={};for(const c of characters.filter(adult).filter(c=>!max(c)).slice(0,100)){
  const id=String(c.id);if(occupiedIds.map(String).includes(id))continue;
  const view=readResidenceView({previous,commerce,worldId,actorId:id,cityMs,realMs});
  if(view&&(view.homes.length||view.grants.length||view.activities.length))out[id]=view;
 }
 return out;
}
