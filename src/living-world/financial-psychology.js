// Owner-scoped financial memories. No automatic changes to affection,
// attraction, consent, trust scores or canonical personality.
import {createHash} from "node:crypto";
import {readEconomyAccounts} from "./city-economy.js";
import {readOwnerCommerce} from "./city-inventory.js";
import {readFamilyRequests} from "./family-requests.js";
const DAY=86400000,KEEP=90*DAY,MAX=500,MAX_PROMISES=120;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const isMax=c=>adult(c)&&["макс","max"].includes(String(c.name??"").trim().toLocaleLowerCase("ru-RU"));
const traits=["material_interest","generosity","gift_appreciation","financial_independence","luxury_preference","gift_jealousy"];
const kinds=new Set(["received_support","paid_request","accepted_gift","declined_request","promise_fulfilled"]);
function validMemory(p,w,realMs){
 if(p==null)return [];
 if(p.version!==1||p.worldId!==w||!Array.isArray(p.items)||p.items.length>MAX)return null;
 const seen=new Set(),out=[];
 for(const x of p.items){
  if(!x||!kinds.has(x.kind)||!key(x.observerId)||!key(x.subjectId)||x.observerId===x.subjectId||!hex(x.sourceId)||x.id!==hash(w,x.kind,x.observerId,x.subjectId,x.sourceId)||seen.has(x.id)||!time(x.at)||x.at>realMs||!(x.amount===null||Number.isSafeInteger(x.amount)&&x.amount>=0&&x.amount<=1000000000))return null;
  seen.add(x.id);out.push({...x});
 }
 return out;
}
function readPromises(p,w,realMs){
 if(p==null)return [];
 if(p.version!==1||p.worldId!==w||!Array.isArray(p.items)||p.items.length>MAX_PROMISES)return null;
 const seen=new Set(),out=[];
 for(const x of p.items){
  if(!x||!hex(x.requestId)||seen.has(x.requestId)||!key(x.payerId)||!key(x.requesterId)||x.payerId===x.requesterId||!time(x.createdAt)||x.createdAt>realMs||!time(x.dueCityAt)||x.id!==hash(w,x.requestId,x.payerId,x.requesterId))return null;
  seen.add(x.requestId);out.push({...x});
 }
 return out;
}
// Only an explicit player action may promise payment. Overdue is not broken
// automatically. The actual matching paid request is the fulfillment proof.
export function promiseFamilyPayment({previous,requests,worldId,characters,playerId,requestId,cityMs,realMs}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!Array.isArray(characters)||characters.filter(c=>isMax(c)&&String(c.id)===playerId).length!==1)return fail("invalid_actor");
 const rows=readPromises(previous,worldId,realMs);
 if(!rows||rows.length>=MAX_PROMISES||rows.some(x=>x.requestId===requestId))return fail("promise_unavailable");
 const r=readFamilyRequests({previous:requests,worldId,actorId:playerId,cityMs,realMs}).find(r=>r.id===requestId&&r.payerId===playerId&&r.display_status==="pending");
 if(!r||!time(r.createdCityAt+2*DAY))return fail("request_unavailable");
 rows.push({id:hash(worldId,r.id,r.payerId,r.requesterId),requestId:r.id,payerId:r.payerId,requesterId:r.requesterId,createdAt:realMs,dueCityAt:r.createdCityAt+2*DAY});
 return {ok:true,state:{version:1,worldId,items:rows}};
}
export function advanceFinancialMemory({previous,economy,commerce,requests,promises,worldId,characters,cityMs,realMs}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!Array.isArray(characters))return previous;
 const rows=validMemory(previous,worldId,realMs),accounts=readEconomyAccounts(economy,worldId,realMs),pledges=readPromises(promises,worldId,realMs);
 if(!rows||!accounts||!pledges)return previous;
 const roster=new Map(characters.filter(adult).map(c=>[String(c.id),c]));
 const out=rows.filter(x=>realMs-x.at<=KEEP),seen=new Set(out.map(x=>x.id));
 function add(kind,observerId,subjectId,sourceId,at,amount=null){
  if(!roster.has(observerId)||!roster.has(subjectId)||observerId===subjectId||!hex(sourceId)||!time(at)||at>realMs||realMs-at>KEEP)return;
  const id=hash(worldId,kind,observerId,subjectId,sourceId);
  if(seen.has(id))return;
  out.push({id,kind,observerId,subjectId,sourceId,at,amount});seen.add(id);
 }
 for(const a of accounts)for(const t of a.journal){
  if(t.kind==="transfer_in")add("received_support",a.actorId,t.counterpartyId,t.id,t.realAt,t.amount);
  if(t.kind==="purchase_cart"&&t.beneficiaryId)add("paid_request",t.beneficiaryId,a.actorId,t.id,t.realAt,t.amount);
 }
 for(const [id] of roster){
  const view=readOwnerCommerce({previous:commerce,worldId,actorId:id,cityMs,realMs});
  for(const g of view?.gifts||[])if(g.toId===id&&g.status==="accepted")add("accepted_gift",id,g.fromId,g.id,g.resolvedRealAt);
  for(const r of readFamilyRequests({previous:requests,worldId,actorId:id,cityMs,realMs})){
   if(r.requesterId!==id)continue;
   if(r.status==="declined")add("declined_request",id,r.payerId,r.id,r.resolvedRealAt);
   const p=pledges.find(p=>p.requestId===r.id&&p.requesterId===id&&p.payerId===r.payerId);
   if(p&&r.status==="paid"&&r.resolvedRealAt>=p.createdAt&&out.some(x=>x.kind==="paid_request"&&x.sourceId===r.receiptId&&x.observerId===id&&x.subjectId===r.payerId))add("promise_fulfilled",id,r.payerId,p.id,r.resolvedRealAt);
  }
 }
 return {version:1,worldId,items:out.sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id)).slice(-MAX)};
}
// Optional authored financial traits take precedence. Otherwise neutral,
// stable per-character defaults are merely fictional simulation hints.
export function financialProfile(character,worldId){
 if(!adult(character)||!key(worldId))return null;
 return Object.fromEntries(traits.map(t=>{
  const v=character.financial_profile?.[t];
  const fallback=30+parseInt(hash(worldId,String(character.id),t).slice(0,4),16)%41;
  return [t,Number.isInteger(v)&&v>=0&&v<=100?v:fallback];
 }));
}
export function readFinancialPsychology({previous,requests,promises,worldId,characters,cityMs,realMs,occupiedIds=[]}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return {};
 const rows=validMemory(previous,worldId,realMs),pledges=readPromises(promises,worldId,realMs);
 if(!rows||!pledges)return {};
 const blocked=new Set(occupiedIds.map(String)),out={};
 for(const c of characters.filter(adult).filter(c=>!isMax(c)).slice(0,100)){
  const id=String(c.id);if(blocked.has(id))continue;
  const own=readFamilyRequests({previous:requests,worldId,actorId:id,cityMs,realMs}).filter(r=>r.requesterId===id);
  const recent=rows.filter(x=>x.observerId===id&&realMs-x.at<=KEEP).slice(-12);
  out[id]={profile:financialProfile(c,worldId),memories:recent.map(x=>({kind:x.kind,subject_id:x.subjectId,amount:x.amount,days_ago:Math.floor((realMs-x.at)/DAY)})),wishes:own.slice(-10).map(r=>({request_id:r.id,lines:r.lines,status:r.display_status,total:r.total})),promises:pledges.filter(p=>p.requesterId===id).slice(-5).map(p=>({request_id:p.requestId,status:own.find(r=>r.id===p.requestId)?.status==="paid"?"fulfilled":cityMs>=p.dueCityAt?"overdue":"pending"}))};
 }
 return out;
}
