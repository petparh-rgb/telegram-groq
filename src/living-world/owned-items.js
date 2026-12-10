// Usage state is separate from original receipt quantity and gift history.
// No item deletion, invented ownership, or automatic reduction from prose.
import {createHash} from "node:crypto";
import {CITY_COAST_VOUCHER} from "./vacation-config.js";
const H=3600000,MAX=600;
const consumables=new Set([CITY_COAST_VOUCHER,"groceries","cosmetics","intimate_hygiene","condoms","personal_lubricant"]);
const wearable=Object.freeze({clothing:"clothing",shoes:"shoes",underwear:"underwear"});
const placements=new Set(["carried","home","worn"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
export const remainingQuantity=i=>i.quantity-(i.usage?.consumed??0);
export const itemPlacement=i=>i.usage?.placement??"carried";
export function validItemUsage(i,w,cityMs,realMs){
 if(i.usage===undefined)return true;
 const u=i.usage;
 return u&&placements.has(u.placement)&&Number.isInteger(u.consumed)&&u.consumed>=0&&u.consumed<=i.quantity&&(!u.consumed||consumables.has(i.sku))&&(u.placement!=="worn"||Object.hasOwn(wearable,i.sku)&&u.consumed===0)&&time(u.cityAt)&&u.cityAt>=i.acquiredAt&&u.cityAt<=cityMs&&time(u.realAt)&&u.realAt<=realMs&&key(u.actorId)&&u.actorId===i.ownerId&&hex(u.operationId)&&(u.storageId===undefined||u.placement==="home"&&hex(u.storageId));
}
export function validItemOperations(state,w,realMs){
 const rows=state.itemOperations??[];
 if(!Array.isArray(rows)||rows.length>MAX)return false;
 const seen=new Set(),actors=new Map();
 for(const x of rows){
  if(!x||!key(x.actorId)||!time(x.realAt)||x.realAt>realMs||!hex(x.id)||seen.has(x.id)||typeof x.source!=="string"||x.source.length>300||!x.source.startsWith("worldlife:"+w+":")||x.id!==hash(w,x.actorId,x.source)||actors.has(x.actorId)&&x.realAt<=actors.get(x.actorId))return false;
  seen.add(x.id);actors.set(x.actorId,x.realAt);
 }
 return true;
}
export function validWardrobe(state){
 const slots=new Set();
 for(const i of state.items){
  if(itemPlacement(i)!=="worn")continue;
  const slot=JSON.stringify([i.ownerId,wearable[i.sku]]);
  if(slots.has(slot))return false;
  slots.add(slot);
 }
 return true;
}
// Mutates only a validated cloned commerce state. Adapter must establish
// actor identity and own-home presence from trusted state, never client text.
export function applyOwnedItemOperation(state,{actorId,action,cityMs,realMs,source,atOwnHome=false,storageId}={}){
 const fail=reason=>({ok:false,reason});
 if(!key(actorId)||!time(cityMs)||!time(realMs)||!action||typeof source!=="string"||!source.startsWith("worldlife:"+state.worldId+":")||source.length>300)return fail("invalid_operation");
 const ops=state.itemOperations??[];
 const id=hash(state.worldId,actorId,source);
 if(ops.length>=MAX||ops.some(x=>x.id===id)||ops.some(x=>x.actorId===actorId&&x.realAt>=realMs))return fail("replay_or_limit");
 const i=state.items.find(i=>i.id===action.item_id&&i.ownerId===actorId);
 if(!i||remainingQuantity(i)<=0||cityMs<i.acquiredAt||i.usage&&realMs<=i.usage.realAt||state.gifts.some(g=>g.itemId===i.id&&g.status==="pending"))return fail("item_unavailable");
 const placement=itemPlacement(i);
 let next=placement,consumed=i.usage?.consumed??0,other=null;
 if(action.kind==="store"){
  if(!atOwnHome||placement!=="carried"||storageId!==undefined&&!hex(storageId))return fail("home_or_item_unavailable");
  next="home";
 }else if(action.kind==="retrieve"){
  if(!atOwnHome||placement!=="home"||i.usage?.storageId!==storageId)return fail("home_or_item_unavailable");
  next="carried";
 }else if(action.kind==="wear"){
  if(!Object.hasOwn(wearable,i.sku)||placement!=="carried")return fail("not_wearable");
  other=state.items.find(x=>x.ownerId===actorId&&x.id!==i.id&&itemPlacement(x)==="worn"&&wearable[x.sku]===wearable[i.sku]);
  if(other?.usage&&realMs<=other.usage.realAt)return fail("stale_outfit");
  next="worn";
 }else if(action.kind==="remove"){
  if(placement!=="worn")return fail("not_worn");
  next="carried";
 }else if(action.kind==="consume"){
  if(!consumables.has(i.sku)||placement!=="carried"||!Number.isInteger(action.quantity)||action.quantity<1||action.quantity>remainingQuantity(i))return fail("invalid_quantity");
  consumed+=action.quantity;
 }else return fail("unknown_operation");
 const usage=(item,placement,consumed)=>({placement,consumed,cityAt:cityMs,realAt:realMs,actorId,operationId:id});
 if(other)other.usage=usage(other,"carried",other.usage?.consumed??0);
 i.usage={...usage(i,next,consumed),...(next==="home"&&storageId!==undefined?{storageId}:{})};
 state.itemOperations=[...ops,{id,actorId,source,realAt:realMs}];
 return {ok:true};
}
export function projectOwnedItems(items){
 const available=items.filter(i=>remainingQuantity(i)>0);
 return {
  items:available.map(i=>({...i,remaining:remainingQuantity(i),placement:itemPlacement(i)})),
  // Only ordinary outer clothing is visible in scenes; private garments,
  // purchases and personal-care supplies are never exposed to observers.
  visibleOutfit:available.filter(i=>itemPlacement(i)==="worn"&&["clothing","shoes"].includes(i.sku)).map(i=>({sku:i.sku})),
  storedCount:available.filter(i=>itemPlacement(i)==="home").length
 };
}
