// Explicit player mandate for a fictional family card and periodic support.
// This is NOT a shared unrestricted account. Default is disabled.
import {applyPlayerTransfer,readPlayerWallet} from "./city-economy.js";
import {resolveFamilyRequest,readFamilyRequests} from "./family-requests.js";
const DAY=86400000,PERIOD=30*DAY,LIMIT=1000000;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=LIMIT;
const name=c=>String(c?.name??"").trim().toLocaleLowerCase("ru-RU");
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const pair=characters=>{
 if(!Array.isArray(characters))return null;
 const max=characters.filter(c=>adult(c)&&["макс","max"].includes(name(c)));
 const sofia=characters.filter(c=>adult(c)&&["софия","sofia"].includes(name(c)));
 return max.length===1&&sofia.length===1?{payerId:String(max[0].id),beneficiaryId:String(sofia[0].id)}:null;
};
function valid(p,w,ids,cityMs,realMs){
 return p?.version===1&&p.worldId===w&&p.payerId===ids.payerId&&p.beneficiaryId===ids.beneficiaryId&&typeof p.enabled==="boolean"&&amount(p.dailyLimit)&&amount(p.monthlyAllowance)&&amount(p.spentToday)&&p.spentToday<=LIMIT&&time(p.dayStart)&&p.dayStart%DAY===0&&p.dayStart<=cityMs&&time(p.nextAllowanceAt)&&time(p.updatedAt)&&p.updatedAt<=realMs&&Number.isSafeInteger(p.revision)&&p.revision>=1;
}
// Call only from authenticated player action, never a generated NPC proposal.
// Revising or disabling a mandate does not reset daily spending counters.
export function configureFamilyBank({previous,worldId,characters,playerId,cityMs,realMs,expectedRevision,enabled,dailyLimit=0,monthlyAllowance=0}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 const ids=pair(characters);
 if(!ids||ids.payerId!==playerId||!key(worldId)||!time(cityMs)||!time(realMs)||typeof enabled!=="boolean"||!amount(dailyLimit)||!amount(monthlyAllowance)||!time(cityMs+PERIOD))return fail("invalid_mandate");
 if(previous!=null&&(!valid(previous,worldId,ids,cityMs,realMs)||realMs<=previous.updatedAt))return fail("invalid_previous");
 if(expectedRevision!==(previous?.revision??0)||expectedRevision>=Number.MAX_SAFE_INTEGER)return fail("stale_revision");
 const dayStart=Math.floor(cityMs/DAY)*DAY;
 return {ok:true,state:{version:1,worldId,...ids,enabled,dailyLimit:enabled?dailyLimit:0,monthlyAllowance:enabled?monthlyAllowance:0,spentToday:previous?.dayStart===dayStart?previous.spentToday:0,dayStart,nextAllowanceAt:previous?.enabled&&previous.monthlyAllowance===monthlyAllowance?previous.nextAllowanceAt:cityMs+PERIOD,revision:expectedRevision+1,updatedAt:realMs}};
}
export function readFamilyBank({previous,worldId,characters,actorId,cityMs,realMs}={}){
 const ids=pair(characters);
 if(!ids||![ids.payerId,ids.beneficiaryId].includes(actorId)||!time(cityMs)||!time(realMs)||!valid(previous,worldId,ids,cityMs,realMs))return null;
 const spent=previous.dayStart===Math.floor(cityMs/DAY)*DAY?previous.spentToday:0;
 return {enabled:previous.enabled,dailyLimit:previous.dailyLimit,remainingToday:Math.max(0,previous.dailyLimit-spent),monthlyAllowance:previous.monthlyAllowance,nextAllowanceAt:previous.nextAllowanceAt,revision:previous.revision};
}
// Trusted tick only: at most one allowance per tick, never backfills missed
// months, and at most one approved request within the explicit daily cap.
// Both wallet and goods/request state must be committed with mandate state.
export function advanceFamilyBank({mandate,previous,commerce,requests,worldId,characters,cityMs,realMs,world,occupiedIds=[],conditionsEnabled=false}={}){
 const unchanged={mandate,state:previous,commerce,requests,changed:false};
 const ids=pair(characters);
 if(!ids||!time(cityMs)||!time(realMs)||!Array.isArray(occupiedIds)||!valid(mandate,worldId,ids,cityMs,realMs)||!mandate.enabled||occupiedIds.map(String).includes(ids.beneficiaryId))return unchanged;
 const dayStart=Math.floor(cityMs/DAY)*DAY;
 const next={...mandate,dayStart,spentToday:mandate.dayStart===dayStart?mandate.spentToday:0};
 const wallet=readPlayerWallet({previous,worldId,characters,playerId:ids.payerId,realMs});
 if(!wallet)return unchanged;
 const common={previous,worldId,characters,playerId:ids.payerId,cityMs,realMs,sequence:wallet.nextSequence};
 if(next.monthlyAllowance>0&&cityMs>=next.nextAllowanceAt&&time(cityMs+PERIOD)){
  const paid=applyPlayerTransfer({...common,recipientId:ids.beneficiaryId,amount:next.monthlyAllowance});
  if(paid.ok)return {...unchanged,changed:true,state:paid.state,mandate:{...next,nextAllowanceAt:cityMs+PERIOD}};
 }
 if(next.dailyLimit>next.spentToday){
  const pending=readFamilyRequests({previous:requests,worldId,actorId:ids.beneficiaryId,cityMs,realMs}).filter(r=>r.display_status==="pending"&&r.payerId===ids.payerId&&r.requesterId===ids.beneficiaryId&&r.total<=next.dailyLimit-next.spentToday);
  for(const r of pending){
   const paid=resolveFamilyRequest({...common,requests,commerce,requestId:r.id,decision:"pay",world,conditionsEnabled});
   if(paid.ok)return {changed:true,state:paid.state,commerce:paid.commerce,requests:paid.requests,mandate:{...next,spentToday:next.spentToday+r.total}};
  }
 }
 return unchanged;
}
