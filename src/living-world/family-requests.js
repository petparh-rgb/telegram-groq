// Purchase requests are voluntary and never debit another actor automatically.
// The authenticated adapter must commit economy, inventory and requests under
// one world lock. No real money, financial integrations or relationship edits.
import {createHash} from "node:crypto";
import {quoteCityCart} from "./city-economy.js";
import {applyPlayerCommerceCart} from "./city-inventory.js";
import {isOnlineStore} from "./city-catalog.js";
import {projectWorldLocation} from "../city-world-location.js";
const DAY=86400000,MAX=120;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const name=c=>String(c?.name??"").trim().toLocaleLowerCase("ru-RU");
const isMax=c=>adult(c)&&["макс","max"].includes(name(c));
const isSofia=c=>adult(c)&&["софия","sofia"].includes(name(c));
function read(previous,w,cityMs,realMs){
 if(previous==null)return [];
 if(previous.version!==1||previous.worldId!==w||!Array.isArray(previous.items)||previous.items.length>MAX)return null;
 const ids=new Set(),evidence=new Set(),out=[];
 for(const x of previous.items){
  if(!x||!key(x.requesterId)||!key(x.payerId)||x.requesterId===x.payerId||!time(x.createdCityAt)||x.createdCityAt>cityMs||!time(x.createdRealAt)||x.createdRealAt>realMs||typeof x.eventKey!=="string"||!x.eventKey.startsWith("worldlife:"+w+":")||x.eventKey.length>300||evidence.has(x.eventKey)||x.id!==hash(w,x.requesterId,x.payerId,x.eventKey)||ids.has(x.id)||!["pending","paid","declined"].includes(x.status))return null;
  const quote=quoteCityCart({lines:x.lines,storeId:x.storeId,cityMs:x.createdCityAt});
  if(!quote||x.total!==quote.total||!(x.status==="pending"?x.resolvedRealAt===null&&x.receiptId===null:time(x.resolvedRealAt)&&x.resolvedRealAt>x.createdRealAt&&x.resolvedRealAt<=realMs&&(x.status==="paid"?/^[a-f0-9]{32}$/.test(x.receiptId||""):x.receiptId===null)))return null;
  ids.add(x.id);evidence.add(x.eventKey);out.push(structuredClone(x));
 }
 return out;
}
export function readFamilyRequests({previous,worldId,actorId,cityMs,realMs}={}){
 if(!key(worldId)||!key(actorId)||!time(cityMs)||!time(realMs))return [];
 return (read(previous,worldId,cityMs,realMs)||[]).filter(x=>x.payerId===actorId||x.requesterId===actorId).map(x=>({...x,display_status:x.status==="pending"&&cityMs>=x.createdCityAt+2*DAY?"expired":x.status}));
}
export function advanceFamilyRequests({previous,worldId,characters,cityMs,realMs,realStart,occupiedIds=[],proposals,savedRows,runKey,eventCityAt,world}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!time(realStart)||realStart>realMs||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const rows=read(previous,worldId,cityMs,realMs);
 if(!rows)return previous;
 const max=characters.filter(isMax),sofia=characters.filter(isSofia);
 if(max.length!==1||sofia.length!==1)return previous;
 const payerId=String(max[0].id),requesterId=String(sofia[0].id);
 if(occupiedIds.map(String).includes(requesterId))return previous;
 const inputs=Array.isArray(proposals)?proposals.slice(0,4):[];
 const events=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")?savedRows.slice(0,24):[];
 for(const p of inputs){
  if(rows.length>=MAX||rows.filter(x=>x.status==="pending"&&cityMs<x.createdCityAt+2*DAY).length>=5)break;
  if(p?.actor_id!==requesterId||typeof p.event_description!=="string")continue;
  const same=ids=>Array.isArray(ids)&&ids.length===1&&ids[0]===requesterId;
  const matches=events.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&typeof e.event_key==="string"&&e.event_key.startsWith(runKey+":event:")&&e.event_key.length<=300&&same(e.participant_ids)&&same(e.known_by)&&e.description===p.event_description.trim()&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realMs&&!rows.some(x=>x.eventKey===e.event_key));
  if(matches.length!==1)continue;
  const at=Date.parse(matches[0].occurred_at),ct=typeof eventCityAt==="function"?eventCityAt(at):NaN;
  if(!time(ct)||ct>cityMs)continue;
  const q=quoteCityCart({lines:p.lines,storeId:p.store_id,cityMs:ct});
  if(!q)continue;
  const basketKey=lines=>JSON.stringify(lines.map(({sku,quantity})=>[sku,quantity]).sort(([a],[b])=>a.localeCompare(b)));
  if(rows.some(r=>r.requesterId===requesterId&&r.storeId===p.store_id&&r.status==="pending"&&cityMs<r.createdCityAt+2*DAY&&basketKey(r.lines)===basketKey(q.lines)))continue;
  if(!isOnlineStore(p.store_id)){
   const pos=projectWorldLocation({world_state:world},requesterId,new Date(at));
   if(!pos||pos.locationId!==p.store_id||at-Date.parse(pos.observedAt)>30*60000)continue;
  }
  rows.push({id:hash(worldId,requesterId,payerId,matches[0].event_key),requesterId,payerId,eventKey:matches[0].event_key,storeId:p.store_id,lines:q.lines.map(({sku,quantity})=>({sku,quantity})),total:q.total,createdCityAt:ct,createdRealAt:at,status:"pending",resolvedRealAt:null,receiptId:null});
  break;
 }
 return {version:1,worldId,items:rows};
}
export function resolveFamilyRequest({requests,previous,commerce,worldId,characters,playerId,requestId,decision,sequence,cityMs,realMs,world,conditionsEnabled=false}={}){
 const fail=reason=>({ok:false,reason,requests,state:previous,commerce});
 if(!key(worldId)||!key(playerId)||!time(cityMs)||!time(realMs)||!Array.isArray(characters)||!["pay","decline"].includes(decision)||characters.filter(c=>isMax(c)&&String(c.id)===playerId).length!==1)return fail("invalid_request");
 const rows=read(requests,worldId,cityMs,realMs);
 if(!rows)return fail("invalid_requests");
 const r=rows.find(x=>x.id===requestId&&x.payerId===playerId&&x.status==="pending");
 if(!r||realMs<=r.createdRealAt||cityMs>=r.createdCityAt+2*DAY||characters.filter(c=>isSofia(c)&&String(c.id)===r.requesterId).length!==1)return fail("request_unavailable");
 if(decision==="decline"){
  r.status="declined";r.resolvedRealAt=realMs;
  return {ok:true,requests:{version:1,worldId,items:rows},state:previous,commerce};
 }
 const q=quoteCityCart({lines:r.lines,storeId:r.storeId,cityMs});
 if(!q||q.total!==r.total)return fail("price_or_availability_changed");
 let confirmedLocationId;
 if(!isOnlineStore(r.storeId)){
  const pos=projectWorldLocation({world_state:world},r.requesterId,new Date(realMs));
  if(!pos||pos.locationId!==r.storeId||realMs-Date.parse(pos.observedAt)>30*60000)return fail("requester_not_present");
  confirmedLocationId=pos.locationId;
 }
 const result=applyPlayerCommerceCart({commerce,previous,worldId,characters,playerId,sequence,cityMs,realMs,lines:r.lines,storeId:r.storeId,confirmedLocationId,conditionsEnabled,beneficiaryId:r.requesterId,requestId:r.id});
 if(!result.ok)return fail(result.reason);
 r.status="paid";r.resolvedRealAt=realMs;r.receiptId=result.receipt.id;
 return {...result,requests:{version:1,worldId,items:rows}};
}
