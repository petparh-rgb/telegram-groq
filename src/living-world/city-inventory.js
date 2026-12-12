// Receipt-backed ownership and delivery. Keep money and goods in one
// world-state commit; the caller must use the existing world lock.
import {createHash} from "node:crypto";
import {CITY_CATALOG,isOnlineStore} from "./city-catalog.js";
import {readEconomyAccounts,applyPlayerCart} from "./city-economy.js";
import {validItemUsage,validItemOperations,validWardrobe,remainingQuantity,itemPlacement,applyOwnedItemOperation,projectOwnedItems} from "./owned-items.js";
import {confirmedSharedHome} from "../shared-home-presence.js";
import {readAssetRegistry,importAssetReceipt,projectAssets,projectCarGifts} from "./property-assets.js";
import {CITY_COAST_VOUCHER} from "./vacation-config.js";
const H=3600000,MAX=600,MAX_GIFTS=300;
const goods=new Set(Object.values(CITY_CATALOG).filter(item=>item.kind==="goods").map(item=>item.id));
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
const isAdult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const isPlayer=c=>["макс","max"].includes(String(c?.name??"").trim().toLocaleLowerCase("ru-RU"));
const itemId=(w,r,sku)=>hash(w,r,sku);
const orderId=(w,r)=>hash(w,r,"order");
const validLines=xs=>Array.isArray(xs)&&xs.length>0&&xs.length<=12&&new Set(xs.map(x=>x?.sku)).size===xs.length&&xs.every(x=>Object.hasOwn(CITY_CATALOG,x?.sku)&&Number.isInteger(x.quantity)&&x.quantity>=1&&x.quantity<=5);
export function readCityInventory(previous,w,cityMs,realMs){
 if(previous==null)return {version:1,worldId:w,orders:[],items:[],gifts:[]};
 if(previous.version!==1||previous.worldId!==w||!Array.isArray(previous.orders)||previous.orders.length>MAX||!Array.isArray(previous.items)||previous.items.length>MAX||!Array.isArray(previous.gifts)||previous.gifts.length>MAX_GIFTS)return null;
 const orders=new Set(),receipts=new Set(),items=new Set(),gifts=new Set(),active=new Set(),evidence=new Set();
 const evidenceOk=v=>typeof v==="string"&&v.length<=300&&v.startsWith("worldlife:"+w+":")&&!evidence.has(v);
 for(const o of previous.orders){
  if(!hex(o?.receiptId)||o.id!==orderId(w,o.receiptId)||orders.has(o.id)||receipts.has(o.receiptId)||!key(o.buyerId)||!isOnlineStore(o.storeId)||!validLines(o.lines)||!o.lines.every(x=>CITY_CATALOG[x.sku].locations.includes(o.storeId))||!time(o.paidAt)||o.paidAt>cityMs||!time(o.readyAt)||o.readyAt-o.paidAt!==6*H||!["paid","received"].includes(o.status)||!(o.status==="paid"?o.receivedAt===null:time(o.receivedAt)&&o.receivedAt>=o.readyAt&&o.receivedAt<=cityMs))return null;
  if(o.receiveEvidence!==undefined){if(o.status!=="received"||!evidenceOk(o.receiveEvidence))return null;evidence.add(o.receiveEvidence);}
  orders.add(o.id);receipts.add(o.receiptId);
 }
 for(const i of previous.items){
  if(!hex(i?.receiptId)||!goods.has(i.sku)||i.id!==itemId(w,i.receiptId,i.sku)||items.has(i.id)||!key(i.buyerId)||!key(i.ownerId)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>5||!time(i.acquiredAt)||i.acquiredAt>cityMs)return null;
  if(!validItemUsage(i,w,cityMs,realMs))return null;
  const order=previous.orders.find(o=>o.receiptId===i.receiptId);
  if(order&&(order.status!=="received"||order.buyerId!==i.buyerId||!order.lines.some(x=>x.sku===i.sku&&x.quantity===i.quantity)||i.acquiredAt!==order.receivedAt))return null;
  items.add(i.id);
 }
 for(const o of previous.orders)if(o.status==="received"&&o.lines.some(x=>goods.has(x.sku)&&!items.has(itemId(w,o.receiptId,x.sku))))return null;
 // Reconstruct ownership from chronological accepted gifts.
 const owner=new Map(previous.items.map(i=>[i.id,i.buyerId]));
 for(const g of previous.gifts){
  const i=previous.items.find(i=>i.id===g?.itemId);
  if(!i||!hex(g.id)||g.id!==hash(w,g.itemId,g.fromId,g.toId,g.offeredRealAt)||gifts.has(g.id)||!key(g.fromId)||!key(g.toId)||g.fromId===g.toId||owner.get(g.itemId)!==g.fromId||!time(g.offeredRealAt)||g.offeredRealAt>realMs||!["pending","accepted","declined"].includes(g.status)||!(g.status==="pending"?g.resolvedRealAt===null:time(g.resolvedRealAt)&&g.resolvedRealAt>g.offeredRealAt&&g.resolvedRealAt<=realMs)||active.has(g.itemId))return null;
  if(g.evidenceKey!==undefined){if(typeof g.evidenceKey!=="string"||!g.evidenceKey.startsWith("worldlife:"+w+":")||evidence.has(g.evidenceKey))return null;evidence.add(g.evidenceKey);}
  if(g.resolutionKey!==undefined){if(g.status==="pending"||typeof g.resolutionKey!=="string"||!g.resolutionKey.startsWith("worldlife:"+w+":")||evidence.has(g.resolutionKey))return null;evidence.add(g.resolutionKey);}
  if(g.status==="pending")active.add(g.itemId);
  if(g.status==="accepted")owner.set(g.itemId,g.toId);
  gifts.add(g.id);
 }
 if(previous.items.some(i=>owner.get(i.id)!==i.ownerId)||!validItemOperations(previous,w,realMs)||!validWardrobe(previous))return null;
 for(const op of previous.itemOperations??[]){if(!evidenceOk(op.source))return null;evidence.add(op.source);}
 if(previous.items.some(i=>i.usage&&!(previous.itemOperations||[]).some(op=>op.id===i.usage.operationId&&op.actorId===i.ownerId&&op.realAt===i.usage.realAt)))return null;
 if(!readAssetRegistry(previous,w,cityMs,realMs))return null;
 return structuredClone(previous);
}
function addItems(state,receiptId,buyerId,lines,cityMs){
 for(const x of lines.filter(x=>goods.has(x.sku))){
  if(state.items.length>=MAX||state.items.some(i=>i.id===itemId(state.worldId,receiptId,x.sku)))return false;
  state.items.push({id:itemId(state.worldId,receiptId,x.sku),receiptId,sku:x.sku,buyerId,ownerId:buyerId,quantity:x.quantity,acquiredAt:cityMs});
 }
 return true;
}
// Only receipt DELTAS from the trusted economy reducer are imported; no
// model-created receipts and no retroactive re-import of old bank history.
export function recordPurchaseDelta({previous,economyBefore,economyAfter,worldId,cityMs,realMs}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!key(worldId)||!time(cityMs)||!time(realMs))return fail("invalid_scope");
 const state=readCityInventory(previous,worldId,cityMs,realMs),before=readEconomyAccounts(economyBefore,worldId,realMs),after=readEconomyAccounts(economyAfter,worldId,realMs);
 if(!state||!before||!after)return fail("invalid_state");
 const old=new Map(before.map(a=>[a.actorId,a]));
 for(const a of after){
  const prior=old.get(a.actorId),last=prior?.lastRealAt??-1;
  for(const t of a.journal.filter(t=>t.realAt>last&&["purchase","purchase_cart"].includes(t.kind))){
   if(t.cityAt>cityMs)return fail("future_receipt");
   const lines=t.kind==="purchase_cart"?t.lines.map(({sku,quantity})=>({sku,quantity})):[{sku:t.category,quantity:1}];
   if(!validLines(lines))return fail("invalid_receipt");
   const beneficiary=t.beneficiaryId??a.actorId;
   if(!key(beneficiary))return fail("invalid_beneficiary");
   const registered=importAssetReceipt(state,t,beneficiary,lines,cityMs);
   if(!registered.ok)return fail(registered.reason);
   if(registered.handled)continue;
   // Services are receipts, not physical possessions. Online orders must
   // contain deliverable goods to create a parcel.
   if(!lines.some(x=>goods.has(x.sku)))continue;
   if(isOnlineStore(t.locationId)&&t.instantGift!==true){
    if(state.orders.length>=MAX||state.orders.some(o=>o.receiptId===t.id)||!time(t.cityAt+6*H))return fail("order_limit_or_duplicate");
    state.orders.push({id:orderId(worldId,t.id),receiptId:t.id,buyerId:beneficiary,payerId:a.actorId,storeId:t.locationId,lines,paidAt:t.cityAt,readyAt:t.cityAt+6*H,status:"paid",receivedAt:null});
   }else if(!addItems(state,t.id,beneficiary,lines,t.cityAt))return fail("inventory_limit_or_duplicate");
  }
 }
 return {ok:true,state};
}
export function readOwnerCommerce({previous,worldId,actorId,cityMs,realMs}={}){
 if(!key(worldId)||!key(actorId)||!time(cityMs)||!time(realMs))return null;
 const state=readCityInventory(previous,worldId,cityMs,realMs);
 if(!state)return null;
 return {...projectOwnedItems(state.items.filter(i=>i.ownerId===actorId)),assets:projectAssets(state,actorId,cityMs),assetGifts:projectCarGifts(state,actorId),orders:state.orders.filter(o=>o.buyerId===actorId).map(o=>({...o,delivery_status:o.status==="received"?"received":cityMs>=o.readyAt?"ready":cityMs>=o.paidAt+3*H?"in_transit":"packing"})),gifts:state.gifts.filter(g=>g.fromId===actorId||g.toId===actorId).slice(-20).map(g=>({...g,sku:state.items.find(i=>i.id===g.itemId)?.sku}))};
}
export function applyCommerceAction({previous,worldId,characters,actorId,cityMs,realMs,action,evidenceKey,atOwnHome=false,operationSource,operationCityMs=cityMs,operationRealMs=realMs,storageId}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!key(worldId)||!key(actorId)||!time(cityMs)||!time(realMs)||!Array.isArray(characters)||!action)return fail("invalid_request");
 const roster=new Map(characters.filter(isAdult).map(c=>[String(c.id),c]));
 if(!roster.has(actorId))return fail("unknown_actor");
 const state=readCityInventory(previous,worldId,cityMs,realMs);
 if(!state)return fail("invalid_state");
 const source=evidenceKey??operationSource;
 if(source!==undefined&&(typeof source!=="string"||source.length>300||!source.startsWith("worldlife:"+worldId+":")||state.gifts.some(g=>g.evidenceKey===source||g.resolutionKey===source)||state.orders.some(o=>o.receiveEvidence===source)||(state.itemOperations??[]).some(op=>op.source===source)))return fail("duplicate_evidence");
 if(["store","retrieve","wear","remove","consume"].includes(action.kind)){
  if(!time(operationCityMs)||!time(operationRealMs)||operationCityMs>cityMs||operationRealMs>realMs)return fail("invalid_operation_time");
  if(state.items.find(i=>i.id===action.item_id)?.sku===CITY_COAST_VOUCHER&&
    (action.kind!=="consume"||!operationSource?.startsWith("worldlife:"+worldId+":vacation:")||!operationSource.endsWith(":redeem")))return fail("voucher_for_gift_only");
  const result=applyOwnedItemOperation(state,{actorId,action,cityMs:operationCityMs,realMs:operationRealMs,source:evidenceKey??operationSource,atOwnHome,storageId});
  if(!result.ok)return fail(result.reason);
 }else if(action.kind==="receive"){
  const o=state.orders.find(o=>o.id===action.order_id&&o.buyerId===actorId);
  if(!o||o.status!=="paid"||cityMs<o.readyAt)return fail("order_not_ready");
  if(!addItems(state,o.receiptId,o.buyerId,o.lines,cityMs))return fail("inventory_limit");
  o.status="received";o.receivedAt=cityMs;if(source)o.receiveEvidence=source;
 }else if(action.kind==="offer_gift"){
  const i=state.items.find(i=>i.id===action.item_id&&i.ownerId===actorId);
  // Whole lot, not a split; private personal-care goods stay non-transferable.
  if(!i||remainingQuantity(i)!==i.quantity||itemPlacement(i)!=="carried"||CITY_CATALOG[i.sku].adultOnly||!roster.has(action.recipient_id)||actorId===action.recipient_id||state.gifts.length>=MAX_GIFTS||state.gifts.some(g=>g.itemId===i.id&&g.status==="pending"))return fail("gift_unavailable");
  if(i.sku===CITY_COAST_VOUCHER&&(!isPlayer(roster.get(actorId))||isPlayer(roster.get(action.recipient_id))||i.quantity!==1))return fail("voucher_for_gift_only");
  const id=hash(worldId,i.id,actorId,action.recipient_id,realMs);
  if(state.gifts.some(g=>g.id===id))return fail("duplicate_gift");
  const last=state.gifts.filter(g=>g.itemId===i.id).at(-1);
  if(last&&realMs<=last.resolvedRealAt)return fail("stale_gift");
  state.gifts.push({id,itemId:i.id,fromId:actorId,toId:action.recipient_id,offeredRealAt:realMs,resolvedRealAt:null,status:"pending",...(source?{evidenceKey:source}:{})});
 }else if(["accept_gift","decline_gift"].includes(action.kind)){
  const g=state.gifts.find(g=>g.id===action.gift_id&&g.toId===actorId&&g.status==="pending");
  const i=g&&state.items.find(i=>i.id===g.itemId&&i.ownerId===g.fromId);
  if(!g||!i||realMs<=g.offeredRealAt)return fail("gift_unavailable");
  if(i.sku===CITY_COAST_VOUCHER&&action.kind==="accept_gift"&&operationSource!=="worldlife:"+worldId+":vacation:"+g.id+":accept")return fail("voucher_for_gift_only");
  g.status=action.kind==="accept_gift"?"accepted":"declined";g.resolvedRealAt=realMs;
  if(source)g.resolutionKey=source;
  if(g.status==="accepted"){i.ownerId=actorId;delete i.usage;}
 }else return fail("unknown_action");
 return {ok:true,state};
}
// Authenticated server adapter must resolve player and world itself.
export function applyPlayerCommerceCart({commerce,previous,...args}={}){
 const paid=applyPlayerCart({previous,...args});
 if(!paid.ok)return {...paid,commerce};
 const recorded=recordPurchaseDelta({previous:commerce,economyBefore:previous,economyAfter:paid.state,worldId:args.worldId,cityMs:args.cityMs,realMs:args.realMs});
 if(!recorded.ok)return {ok:false,reason:recorded.reason,state:previous,commerce};
 return {...paid,commerce:recorded.state};
}
export function readResidentCommerceHints({previous,worldId,characters,cityMs,realMs,occupiedIds=[]}={}){
 if(!Array.isArray(characters)||!Array.isArray(occupiedIds))return {};
 const blocked=new Set(occupiedIds.map(String)),out={};
 for(const c of characters.filter(isAdult).filter(c=>!isPlayer(c)).slice(0,100)){
  const id=String(c.id);if(blocked.has(id))continue;
  const view=readOwnerCommerce({previous,worldId,actorId:id,cityMs,realMs});
  if(view&&(view.items.length||view.orders.length||view.gifts.length||view.assets.length))out[id]={items:view.items.slice(-20),visibleOutfit:view.visibleOutfit,storedCount:view.storedCount,assets:view.assets,orders:view.orders.slice(-10),gifts:view.gifts.filter(g=>g.status==="pending")};
 }
 return out;
}
export function advanceResidentCommerce({previous,worldId,characters,cityMs,realMs,realStart,occupiedIds=[],proposals,savedRows,runKey,eventCityAt,world}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!time(realStart)||realStart>realMs||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 let state=readCityInventory(previous,worldId,cityMs,realMs);
 if(!state)return previous;
 const roster=new Map(characters.filter(isAdult).filter(c=>!isPlayer(c)).map(c=>[String(c.id),c])),blocked=new Set(occupiedIds.map(String));
 const rows=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")?savedRows.slice(0,24):[];
 const before=structuredClone(state),used=new Set();
 for(const p of (Array.isArray(proposals)?proposals:[]).slice(0,4)){
  const id=p?.actor_id;
  if(!roster.has(id)||blocked.has(id)||typeof p.event_description!=="string")continue;
  let ids=[id];
  if(p.kind==="offer_gift"){if(!roster.has(p.recipient_id)||blocked.has(p.recipient_id))continue;ids.push(p.recipient_id);}
  else if(["accept_gift","decline_gift"].includes(p.kind)){const g=before.gifts.find(g=>g.id===p.gift_id&&g.toId===id&&g.status==="pending");if(!g||!roster.has(g.fromId)||blocked.has(g.fromId))continue;ids.push(g.fromId);}
  else if(p.kind==="receive"){if(!before.orders.some(o=>o.id===p.order_id&&o.buyerId===id&&o.status==="paid"))continue;}
  else if(["store","retrieve","wear","remove","consume"].includes(p.kind)){if(!before.items.some(i=>i.id===p.item_id&&i.ownerId===id))continue;}
  else continue;
  const same=xs=>Array.isArray(xs)&&xs.length===ids.length&&[...xs].sort().every((v,i)=>v===[...ids].sort()[i]);
  const m=rows.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&typeof e.event_key==="string"&&e.event_key.startsWith(runKey+":event:")&&!used.has(e.event_key)&&e.description===p.event_description.trim()&&same(e.participant_ids)&&same(e.known_by)&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realMs);
  if(m.length!==1)continue;
  const ct=typeof eventCityAt==="function"?eventCityAt(Date.parse(m[0].occurred_at)):NaN;
  if(!time(ct)||ct>cityMs)continue;
  // Validate delivery readiness at the actual event time, not the later tick.
  if(p.kind==="receive"&&ct<before.orders.find(o=>o.id===p.order_id).readyAt)continue;
  if(["accept_gift","decline_gift"].includes(p.kind)&&Date.parse(m[0].occurred_at)<=before.gifts.find(g=>g.id===p.gift_id).offeredRealAt)continue;
  if(p.kind==="offer_gift"&&!before.items.some(i=>i.id===p.item_id&&i.ownerId===id))continue;
  const isItemAction=["store","retrieve","wear","remove","consume"].includes(p.kind);
  const eventAt=Date.parse(m[0].occurred_at);
  // Shared home is the only currently confirmed own-home authority for NPCs.
  const person=world?.per_character?.[id];
  const atOwnHome=Boolean(person&&!person.private_zone_id&&!person.living_world_trip_id&&confirmedSharedHome({world_state:world},roster.get(id),new Date(eventAt)));
  const result=applyCommerceAction({previous:state,worldId,characters,actorId:id,cityMs,realMs,action:p,evidenceKey:m[0].event_key,atOwnHome,operationCityMs:isItemAction?ct:cityMs,operationRealMs:isItemAction?eventAt:realMs});
  if(result.ok){state=result.state;used.add(m[0].event_key);}
 }
 return state;
}
