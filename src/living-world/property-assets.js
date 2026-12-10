// Fictional registered property, cars and operating costs.
// A receipt is the source of title. No sale, mortgage or private-home entry.
import {createHash} from "node:crypto";
import {getCityLocation,validateCityMove} from "../city-navigation.js";
const DAY=86400000,H=3600000,MAX=240,MAX_TRIPS=480,MAX_PAYMENTS=480,MAX_GIFTS=300;
export const ASSET_TYPES=Object.freeze({
 car_compact:Object.freeze({kind:"car",name:"Городской автомобиль",price:25000,service:"car_service",home:"resparking"}),
 car_business:Object.freeze({kind:"car",name:"Автомобиль бизнес-класса",price:150000,service:"car_service",home:"resparking"}),
 car_luxury:Object.freeze({kind:"car",name:"Премиальный автомобиль",price:450000,service:"car_service",home:"resparking"}),
 apartment:Object.freeze({kind:"property",name:"Квартира",price:250000,service:"property_service",home:"residential"}),
 penthouse:Object.freeze({kind:"property",name:"Пентхаус",price:1250000,service:"property_service",home:"center"}),
 house:Object.freeze({kind:"property",name:"Частный дом",price:850000,service:"property_service",home:"residential"})
});
export const ASSET_SERVICES=Object.freeze({car_service:750,property_service:1200});
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
export const isAssetSku=sku=>Object.hasOwn(ASSET_TYPES,sku);
export const isAssetService=sku=>Object.hasOwn(ASSET_SERVICES,sku);
const roads=new Set(["resparking","centerparking","mallparking","residential","center","park","waterfront","cafe","restaurant","mall","office"]);
const road=id=>roads.has(id)&&Boolean(getCityLocation(id));
export function readAssetRegistry(state,w,cityMs,realMs){
 if(state?.worldId!==w||!time(cityMs)||!time(realMs))return null;
 const rows=state.assets??[],payments=state.assetPayments??[],trips=state.assetTrips??[],gifts=state.assetGifts??[];
 if(!Array.isArray(rows)||rows.length>MAX||!Array.isArray(payments)||payments.length>MAX_PAYMENTS||!Array.isArray(trips)||trips.length>MAX_TRIPS||!Array.isArray(gifts)||gifts.length>MAX_GIFTS)return null;
 const ids=new Set(),receipts=new Set(),byId=new Map(),paid=new Map(),position=new Map(),tripIds=new Set(),lastTripAt=new Map();
 for(const a of rows){
  if(!a||!isAssetSku(a.sku)||!hex(a.receiptId)||!key(a.ownerId)||!key(a.buyerId??a.ownerId)||a.id!==hash(w,a.receiptId,a.sku)||ids.has(a.id)||receipts.has(a.receiptId)||!time(a.acquiredAt)||a.acquiredAt>cityMs||!time(a.nextServiceAt)||a.nextServiceAt<a.acquiredAt+30*DAY)return null;
  const spec=ASSET_TYPES[a.sku];
  if(a.kind!==spec.kind||a.district!==spec.home||a.kind==="car"&&!road(a.parkedAt)||a.kind==="property"&&a.parkedAt!==null)return null;
  ids.add(a.id);receipts.add(a.receiptId);byId.set(a.id,a);paid.set(a.id,a.acquiredAt+30*DAY);position.set(a.id,spec.kind==="car"?spec.home:null);
 }
 // Reconstruct title without rewriting old receipts or trips.
 const owners=new Map(rows.map(a=>[a.id,a.buyerId??a.ownerId])),history=new Map(),pending=new Set(),lastGiftReal=new Map(),lastGiftCity=new Map(),giftIds=new Set();
 for(const g of gifts){
  const a=byId.get(g?.assetId);
  if(!a||a.kind!=="car"||!key(g.fromId)||!key(g.toId)||g.fromId===g.toId||owners.get(a.id)!==g.fromId||
    g.id!==hash(w,a.id,g.fromId,g.toId,g.offeredRealAt)||giftIds.has(g.id)||pending.has(a.id)||
    !time(g.offeredRealAt)||g.offeredRealAt<= (lastGiftReal.get(a.id)??-1)||g.offeredRealAt>realMs||
    !time(g.offeredCityAt)||g.offeredCityAt<a.acquiredAt||g.offeredCityAt< (lastGiftCity.get(a.id)??-1)||g.offeredCityAt>cityMs||
    !getCityLocation(g.locationId)||!["pending","accepted","declined","cancelled"].includes(g.status))return null;
  giftIds.add(g.id);
  if(g.status==="pending"){
   if(g.resolvedRealAt!==null||g.resolvedCityAt!==null)return null;
   pending.add(a.id);continue;
  }
  if(!time(g.resolvedRealAt)||g.resolvedRealAt<=g.offeredRealAt||g.resolvedRealAt>realMs||!time(g.resolvedCityAt)||g.resolvedCityAt<=g.offeredCityAt||g.resolvedCityAt>cityMs)return null;
  lastGiftReal.set(a.id,g.resolvedRealAt);lastGiftCity.set(a.id,g.resolvedCityAt);
  if(g.status==="accepted"){
   owners.set(a.id,g.toId);
   history.set(a.id,[...(history.get(a.id)??[]),g]);
  }
 }
 if(rows.some(a=>a.ownerId!==owners.get(a.id)))return null;
 const ownerAt=(a,at)=>history.get(a.id)?.filter(g=>g.resolvedCityAt<=at).at(-1)?.toId??a.buyerId??a.ownerId;
 for(const p of payments){
  const a=byId.get(p?.assetId);
  if(!a||!hex(p.receiptId)||receipts.has(p.receiptId)||p.ownerId!==ownerAt(a,p.cityAt)||p.sku!==ASSET_TYPES[a.sku].service||p.amount!==ASSET_SERVICES[p.sku]||!time(p.cityAt)||p.cityAt>cityMs||p.cityAt<paid.get(a.id)||!time(p.cityAt+30*DAY))return null;
  receipts.add(p.receiptId);paid.set(a.id,p.cityAt+30*DAY);
 }
 for(const t of trips){
  const a=byId.get(t?.assetId);
  if(!a||a.kind!=="car"||t.ownerId!==ownerAt(a,t.departCityAt)||t.ownerId!==ownerAt(a,t.arriveCityAt)||!hex(t.id)||tripIds.has(t.id)||typeof t.source!=="string"||t.source.length>300||!t.source.startsWith("worldlife:"+w+":")||t.id!==hash(w,t.source,a.id)||!road(t.fromId)||!road(t.toId)||t.fromId===t.toId||position.get(a.id)!==t.fromId||!time(t.departCityAt)||!time(t.arriveCityAt)||!time(t.realAt)||t.realAt>realMs||t.arriveCityAt>cityMs||t.departCityAt<a.acquiredAt||t.arriveCityAt<=t.departCityAt||lastTripAt.has(a.id)&&t.departCityAt<lastTripAt.get(a.id)||!validCarRoute(t.route,t.fromId,t.toId,t.departCityAt,t.arriveCityAt))return null;
  tripIds.add(t.id);position.set(a.id,t.toId);lastTripAt.set(a.id,t.arriveCityAt);
 }
 if(rows.some(a=>a.nextServiceAt!==paid.get(a.id)||a.parkedAt!==position.get(a.id)))return null;
 return {rows,payments,trips,gifts};
}
// Only a newly validated bank receipt can register title or maintenance.
// A cart containing a registered asset or service must contain exactly one.
export function importAssetReceipt(state,receipt,ownerId,lines,cityMs){
 const special=lines.filter(x=>isAssetSku(x.sku)||isAssetService(x.sku));
 if(!special.length)return {ok:true,handled:false};
 const fail=reason=>({ok:false,handled:true,reason});
 if(lines.length!==1||special.length!==1||special[0].quantity!==1||!key(ownerId)||!hex(receipt.id)||!time(receipt.cityAt)||receipt.cityAt>cityMs||!time(receipt.cityAt+30*DAY))return fail("invalid_asset_receipt");
 const sku=special[0].sku,assets=state.assets??[],payments=state.assetPayments??[];
 if(assets.some(a=>a.receiptId===receipt.id)||payments.some(p=>p.receiptId===receipt.id))return fail("duplicate_asset_receipt");
 if(isAssetSku(sku)){
  const spec=ASSET_TYPES[sku];
  if(receipt.amount!==spec.price||assets.length>=MAX||assets.filter(a=>a.ownerId===ownerId&&a.kind===spec.kind).length>=5)return fail("asset_limit");
  state.assets=[...assets,{id:hash(state.worldId,receipt.id,sku),receiptId:receipt.id,buyerId:ownerId,ownerId,sku,kind:spec.kind,district:spec.home,parkedAt:spec.kind==="car"?spec.home:null,acquiredAt:receipt.cityAt,nextServiceAt:receipt.cityAt+30*DAY}];
 }else{
  const a=assets.find(a=>a.id===receipt.assetId&&a.ownerId===ownerId);
  if(!a||ASSET_TYPES[a.sku].service!==sku||receipt.amount!==ASSET_SERVICES[sku]||receipt.cityAt<a.nextServiceAt||payments.length>=MAX_PAYMENTS)return fail("maintenance_not_due_or_unowned");
  state.assetPayments=[...payments,{receiptId:receipt.id,assetId:a.id,ownerId,sku,amount:receipt.amount,cityAt:receipt.cityAt}];
  a.nextServiceAt=receipt.cityAt+30*DAY;
 }
 return {ok:true,handled:true};
}
// A verified location and a separate recipient decision come from the adapter,
 // never from the browser. Physical gift does not move the car.
export function applyCarGift(state,{actorId,recipientId,assetId,giftId,action,cityMs,realMs,confirmedLocationId,inTransit=false}={}){
 const fail=reason=>({ok:false,reason,state});
 const ledger=readAssetRegistry(state,state?.worldId,cityMs,realMs);
 if(!ledger||!key(actorId)||inTransit)return fail("car_gift_unavailable");
 const next=structuredClone(state);
 next.assetGifts??=[];
 if(action==="offer"){
  const a=ledger.rows.find(a=>a.id===assetId&&a.ownerId===actorId&&a.kind==="car");
  if(!a||!key(recipientId)||recipientId===actorId||!getCityLocation(confirmedLocationId)||ledger.gifts.length>=MAX_GIFTS||ledger.gifts.some(g=>g.assetId===assetId&&g.status==="pending"))return fail("car_gift_unavailable");
  const last=ledger.gifts.filter(g=>g.assetId===assetId).at(-1);
  if(last&&(realMs<=last.resolvedRealAt||cityMs<last.resolvedCityAt))return fail("car_gift_unavailable");
  next.assetGifts.push({id:hash(state.worldId,a.id,actorId,recipientId,realMs),assetId:a.id,fromId:actorId,toId:recipientId,locationId:confirmedLocationId,
    offeredCityAt:cityMs,offeredRealAt:realMs,resolvedCityAt:null,resolvedRealAt:null,status:"pending"});
 }else if(["accept","decline","cancel"].includes(action)){
  const g=next.assetGifts.find(g=>g.id===giftId&&g.status==="pending");
  if(!g||actorId!==(action==="cancel"?g.fromId:g.toId)||realMs<=g.offeredRealAt||cityMs<=g.offeredCityAt)return fail("car_gift_unavailable");
  const a=next.assets?.find(a=>a.id===g.assetId&&a.ownerId===g.fromId);
  if(!a)return fail("car_gift_unavailable");
  if(action==="accept"){
   if(next.assets.filter(a=>a.kind==="car"&&a.ownerId===actorId).length>=5||
      ledger.trips.some(t=>t.assetId===a.id&&t.arriveCityAt>=cityMs)||ledger.payments.some(p=>p.assetId===a.id&&p.cityAt>=cityMs))return fail("car_gift_unavailable");
   a.buyerId??=a.ownerId;a.ownerId=actorId;
  }
  g.status={accept:"accepted",decline:"declined",cancel:"cancelled"}[action];
  g.resolvedRealAt=realMs;g.resolvedCityAt=cityMs;
 }else return fail("car_gift_unavailable");
 return readAssetRegistry(next,next.worldId,cityMs,realMs)?{ok:true,state:next}:fail("car_gift_unavailable");
}
export function projectCarGifts(state,actorId){
 return (state.assetGifts??[]).filter(g=>g.fromId===actorId||g.toId===actorId).slice(-20)
   .map(({id,assetId,fromId,toId,status})=>{
    const sku=state.assets.find(a=>a.id===assetId)?.sku;
    return {id,assetId,fromId,toId,status,sku,name:ASSET_TYPES[sku]?.name??"Автомобиль"};
   });
}
export function projectAssets(state,actorId,cityMs){
 return (state.assets??[]).filter(a=>a.ownerId===actorId).map(a=>({...a,name:ASSET_TYPES[a.sku].name,serviceCost:ASSET_SERVICES[ASSET_TYPES[a.sku].service],serviceDue:cityMs>=a.nextServiceAt}));
}
// Route is a proposal only. The graph is still authoritative. A car never
// enters private rooms and a trip must begin at its actual parking position.
export function planOwnedCarRoute(state,{actorId,assetId,fromId,toId,cityMs}={}){
 const a=state?.assets?.find(a=>a.id===assetId&&a.ownerId===actorId&&a.kind==="car");
 if(!a||state.assetGifts?.some(g=>g.assetId===a.id&&g.status==="pending")||!time(cityMs)||cityMs>=a.nextServiceAt||a.parkedAt!==fromId||!road(fromId)||!road(toId)||fromId===toId)return null;
 const queue=[[fromId]],seen=new Set([fromId]);
 while(queue.length){
  const path=queue.shift(),last=path.at(-1),at=cityMs+(path.length-1)*5*60000;
  if(last===toId)return {assetId,fromId,toId,route:path,departCityAt:cityMs,earliestArrivalAt:at};
  for(const id of getCityLocation(last).links)if(road(id)&&!seen.has(id)&&validateCityMove(last,id,new Date(at))&&validateCityMove(last,id,new Date(at+5*60000))){seen.add(id);queue.push([...path,id]);}
 }
 return null;
}
function validCarRoute(route,from,to,start,end){
 return Array.isArray(route)&&route.length>=2&&route.length<=20&&route[0]===from&&route.at(-1)===to&&new Set(route).size===route.length&&route.every(road)&&end>=start+(route.length-1)*5*60000&&route.slice(1).every((id,i)=>validateCityMove(route[i],id,new Date(start+i*5*60000))&&validateCityMove(route[i],id,new Date(start+(i+1)*5*60000)));
}
// Future trusted movement adapter: only use actual confirmed departure and
// arrival evidence, not a model claim, proposed route, or client input.
export function recordConfirmedCarTrip(state,{actorId,assetId,fromId,toId,route,departCityAt,arriveCityAt,realAt,source}={}){
 if(!readAssetRegistry(state,state?.worldId,arriveCityAt,realAt))return {ok:false,reason:"invalid_asset_registry"};
 const a=state?.assets?.find(a=>a.id===assetId&&a.ownerId===actorId&&a.kind==="car"),trips=state?.assetTrips??[];
 if(!a||a.parkedAt!==fromId||!time(realAt)||!time(departCityAt)||!time(arriveCityAt)||departCityAt<a.acquiredAt||departCityAt>=a.nextServiceAt||typeof source!=="string"||source.length>300||!source.startsWith("worldlife:"+state.worldId+":")||trips.length>=MAX_TRIPS||!validCarRoute(route,fromId,toId,departCityAt,arriveCityAt))return {ok:false,reason:"unconfirmed_trip"};
 const id=hash(state.worldId,source,a.id);
 if(trips.some(t=>t.id===id||t.assetId===assetId&&t.arriveCityAt>departCityAt))return {ok:false,reason:"duplicate_or_overlapping_trip"};
 const next=structuredClone(state);
 next.assets.find(a=>a.id===assetId).parkedAt=toId;
 next.assetTrips=[...trips,{id,source,assetId,ownerId:actorId,fromId,toId,route:[...route],departCityAt,arriveCityAt,realAt}];
 return {ok:true,state:next};
}
