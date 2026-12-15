import {readBankRecovery} from "./bank-recovery.js";
import {businessMarket,cityBusinessListing} from "./business-market-catalog.js";
import {getCityLocation} from "../city-navigation.js";

export const businessOwnershipField="city_owned_businesses";
export const businessDay=86_400_000;
const maxMoney=1_000_000_000_000;
const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=maxMoney;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8_640_000_000_000_000;
const field=businessOwnershipField;
const residentKey=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,80}$/u.test(id)&&!["constructor","prototype","__proto__","__player__"].includes(id);
export function businessRecipient(character,playerId){
 const id=String(character?.id??""),age=String(character?.age??"").trim();
 return residentKey(id)&&id!==playerId&&!["max","макс"].includes(String(character?.name??"").trim().toLowerCase())&&
   /^\d{1,3}$/u.test(age)&&+age>=18&&+age<=120;
}
const ledger=(world,worldId,playerId)=>{
 const value=world?.[field];
 if(value===undefined)return {worldId,ownerId:playerId,sequence:0,entries:{}};
 return value?.worldId===worldId&&value.ownerId===playerId&&Number.isSafeInteger(value.sequence)&&value.sequence>=0&&
   value.entries&&typeof value.entries==="object"&&!Array.isArray(value.entries)?value:null;
};
const commercial=listing=>listing?.kind==="business_purchase"&&(listing.locationId===null||!!getCityLocation(listing.locationId));
export function sofiaAgencyUnavailable(world,worldId){
 const state=world?.city_sofia_career;
 return state?.worldId===worldId&&(!!state.agency||state.pending?.listingId==="model-agency");
}
export function playerOwnedAgency(world,worldId){
 const l=ledger(world,worldId,world?.living_world_finance_player_id);
 const e=l?.entries?.["model-agency"];
 return e&&!e.transferredAt?e:null;
}
export function transferPlayerAgency(world,worldId,cityMs,receiptId,recipientId){
 const e=playerOwnedAgency(world,worldId);
 return e?.receiptId===receiptId?transferBusiness({world,worldId,playerId:world.living_world_finance_player_id,
   listingId:"model-agency",recipientId,cityMs}):null;
}
export function transferBusiness({world,worldId,playerId,listingId,recipientId,cityMs}){
 const l=ledger(world,worldId,playerId),e=l?.entries?.[listingId],offer=cityBusinessListing(listingId);
 if(!l||!commercial(offer)||!valid(e,cityMs)||e.transferredAt!==undefined||!residentKey(recipientId)||recipientId===playerId)return null;
 const recovery=listingId==="bank"?readBankRecovery({world,worldId,cityMs}):null;
 const completed=bookBusinessDays(offer,e,Math.floor(cityMs/businessDay)-1,recovery);
 const archived={gross:completed.gross,costs:completed.costs,paid:completed.paid,lastProfit:completed.lastProfit};
 return {...world,[field]:{...l,entries:{...l.entries,[listingId]:{...completed,transferredAt:cityMs,recipientId,
  maxReserve:completed.balance,archived,managerId:null,appointedAt:null}}}};
}
export function assignBusinessManager({world,worldId,playerId,listingId,recipientId,cityMs}){
 const l=ledger(world,worldId,playerId),e=l?.entries?.[listingId];
 if(!l||!commercial(cityBusinessListing(listingId))||!valid(e,cityMs)||e.transferredAt!==undefined||
    (recipientId!==null&&(!residentKey(recipientId)||recipientId===playerId))||(e.managerId??null)===recipientId)return null;
 return {...world,[field]:{...l,entries:{...l.entries,[listingId]:{...e,managerId:recipientId,appointedAt:recipientId===null?null:cityMs}}}};
}
export function registerSofiaAgencyIncome(world,worldId,ownership){
 const playerId=world?.living_world_finance_player_id;
 if(!residentKey(playerId)||!residentKey(ownership?.ownerId)||ownership.payerId!==playerId||
   !time(ownership.openedAt)||!/^[a-f0-9]{32}$/u.test(ownership.receiptId||""))return world;
 const l=ledger(world,worldId,playerId);
 if(!l)return world;
 const e=l.entries["model-agency"];
 // The scene's existing transfer is authoritative; never replace the owner
 // of a business that Max assigned separately through the phone.
 if(e&&(e.transferredAt===undefined||e.recipientId||e.receiptId!==ownership.receiptId))return world;
 const entry=e??{since:ownership.openedAt,through:Math.floor(ownership.openedAt/businessDay),
   receiptId:ownership.receiptId,balance:0,gross:0,costs:0,paid:0,lastProfit:0};
 return {...world,[field]:{...l,entries:{...l.entries,"model-agency":{...entry,
   transferredAt:e?.transferredAt??ownership.openedAt,recipientId:ownership.ownerId,maxReserve:entry.balance,
   archived:{gross:entry.gross,costs:entry.costs,paid:entry.paid,lastProfit:entry.lastProfit}}}}};
}
export function readResidentBusinesses(state,worldId,actorId){
 if(state?.worldId!==worldId||!residentKey(actorId)||!state.entries)return [];
 return Object.entries(state.entries).flatMap(([id,e])=>{
  const listing=cityBusinessListing(id);
  if(!commercial(listing)||!e)return [];
  const owner=e.recipientId===actorId&&time(e.transferredAt);
  const manager=e.managerId===actorId&&time(e.appointedAt)&&e.transferredAt===undefined;
  return owner||manager?[{id,name:listing.name,locationId:listing.locationId,role:owner?"owner":"manager",since:owner?e.transferredAt:e.appointedAt}]:[];
 });
}
export function businessAvailability(world,worldId,playerId,listingId){
 const l=ledger(world,worldId,playerId),offer=cityBusinessListing(listingId);
 if(!l||!commercial(offer)||offer.preOwned)return "business_unavailable";
 if(Object.hasOwn(l.entries,listingId))return "business_owned";
 // A pending gift owns/reserves the same operating business, not a second copy.
 if(listingId==="model-agency"&&sofiaAgencyUnavailable(world,worldId))return "business_unavailable";
 return null;
}
export function maxBusinessCenterDue(world,worldId){
 return world?.city_owned_businesses?.worldId!==worldId||!Object.hasOwn(world.city_owned_businesses.entries??{},"business-center");
}
export function activateMaxBusinessCenter({world,worldId,playerId,cityMs}){
 if(!world||!residentKey(playerId)||!time(cityMs)||!maxBusinessCenterDue(world,worldId))return world;
 const l=ledger(world,worldId,playerId);
 if(!l)return world;
 return {...world,living_world_finance_player_id:playerId,[field]:{...l,entries:{...l.entries,
  "business-center":{since:cityMs,through:Math.floor(cityMs/businessDay),source:"initial_owner",
    balance:0,gross:0,costs:0,paid:0,lastProfit:0}}}};
}
export function registerBusinessPurchase({world,worldId,playerId,listingId,cityMs,receiptId}){
 if(businessAvailability(world,worldId,playerId,listingId)||!time(cityMs)||!/^[a-f0-9]{32}$/u.test(receiptId||""))return null;
 const l=ledger(world,worldId,playerId),day=Math.floor(cityMs/businessDay);
 return {...world,[field]:{...l,entries:{...l.entries,[listingId]:{
  since:cityMs,through:day,receiptId,balance:0,gross:0,costs:0,paid:0,lastProfit:0
 }}}};
}
// One complete trading day at a time (UTC City calendar, day zero is Thursday).
// These are background trading estimates, not named residents or booked visits.
function netDay(listing,day){
 const weekend=(day+4)%7===6||(day+4)%7===0;
 const boost=weekend?(["nightclub","stripclub","bar","cinema"].includes(listing.id)?150:120):100;
 const gross=Math.floor(listing.turnover*boost/100);
 const costs=listing.cost+(weekend?Math.floor((gross-listing.turnover)*0.45):0);
 return {gross,costs};
}
const valid=(e,at)=>e&&time(e.since)&&e.since<=at&&Number.isSafeInteger(e.through)&&
 e.through>=Math.floor(e.since/businessDay)&&[e.gross,e.costs,e.paid,e.balance,e.lastProfit].every(money)&&e.gross===e.costs+e.paid+e.balance;
function bookDays(offer,e,last){
 if(e.through>=last)return e;
 const first=e.through+1,days=last-e.through,weeks=Math.floor(days/7);
 let gross=0,costs=0;
 for(let i=0;i<7;i++){
  const line=netDay(offer,first+i),count=weeks+Number(i<days%7);
  gross+=line.gross*count;costs+=line.costs*count;
 }
 if(!money(e.gross+gross)||!money(e.costs+costs)||!money(e.balance+gross-costs))return e;
 const day=netDay(offer,last);
 return {...e,through:last,gross:e.gross+gross,costs:e.costs+costs,balance:e.balance+gross-costs,lastProfit:day.gross-day.costs};
}
function bookBusinessDays(offer,e,last,recovery){
 if(!recovery)return bookDays(offer,e,last);
 if(recovery.status!=="operational")return e;
 const firstUsable=Math.floor(recovery.readyAt/businessDay);
 if(last<=firstUsable)return e;
 return bookDays(offer,e.through<firstUsable?{...e,through:firstUsable}:e,last);
}
export function readCityBusinesses({world,worldId,playerId,cityMs}){
 const l=ledger(world,worldId,playerId);
 if(!l)return [];
 return Object.values(businessMarket).filter(commercial).map(offer=>{
  const e=Object.hasOwn(l.entries,offer.id)?l.entries[offer.id]:null;
  const transferred=e?.transferredAt!==undefined;
  const owned=valid(e,cityMs)?{since:e.since,
    ...(transferred?(e.archived??{gross:e.gross,costs:e.costs,paid:e.paid,lastProfit:e.lastProfit}):
      {gross:e.gross,costs:e.costs,paid:e.paid,lastProfit:e.lastProfit}),
    paid:transferred?(e.archived?.gross??e.gross)-(e.archived?.costs??e.costs)-(e.maxReserve??e.balance):e.paid,
    balance:transferred?e.maxReserve??e.balance:e.balance,
    nextCloseAt:transferred?null:(e.through+2)*businessDay,transferred,
    recipientId:transferred?e.recipientId??null:null,managerId:transferred?null:e.managerId??null}:null;
  const recovery=offer.id==="bank"?readBankRecovery({world,worldId,cityMs}):null;
  const details=recovery?.absenceLoss&&owned
   ?offer.details+" Внеплановый расход банка за перенос миграции: "+recovery.absenceLoss.toLocaleString("ru-RU")+
    " кредитов из резерва. Остаток резерва: "+recovery.recoveryReserve.toLocaleString("ru-RU")+" кредитов. Восстановление продлено на один игровой день."
   :offer.details;
  return {id:offer.id,name:offer.name,locationId:offer.locationId,price:offer.price,details,
    dailyProfit:offer.id==="bank"&&recovery?.status!=="operational"?0:offer.turnover-offer.cost,owned,
    ...(recovery?{recovery}:{}),available:!businessAvailability(world,worldId,playerId,offer.id)};
 });
}
const owner=(l,e)=>e.transferredAt===undefined?l.ownerId:e.recipientId;
const reserve=e=>e.transferredAt===undefined?0:Math.min(e.balance,e.maxReserve??e.balance);
export function businessSettlementDue({world,worldId,cityMs}){
 if(!time(cityMs)||world?.city_clock?.paused===true||world?.city_clock?.manualPause===true)return false;
 const l=ledger(world,worldId,world?.living_world_finance_player_id);
 if(!l)return false;
 if(registerSofiaAgencyIncome(world,worldId,world.city_sofia_career?.agency)!==world)return true;
 const wallets=world?.living_world_city_economy?.accounts;
 const canPay=id=>{
  if(!residentKey(id))return false;
  const a=wallets?.find?.(a=>a.actorId===id);
  return a?a.balance<maxMoney&&a.earned<maxMoney:Array.isArray(wallets)&&wallets.length<100;
 };
 return Object.entries(l.entries).some(([id,e])=>{
  if(!valid(e,cityMs))return false;
  const recovery=id==="bank"?readBankRecovery({world,worldId,cityMs}):null;
  const last=Math.floor(cityMs/businessDay)-1;
  const ready=!recovery||recovery.status==="operational"&&last>Math.floor(recovery.readyAt/businessDay);
  return ready&&residentKey(owner(l,e))&&(e.transferredAt??0)<=cityMs&&e.through<last||
    canPay(owner(l,e))&&e.balance>reserve(e)||canPay(l.ownerId)&&reserve(e)>0;
 });
}
export function settleBusinessAccounts({world,worldId,playerId,cityMs,pay}){
 if(!businessSettlementDue({world,worldId,cityMs}))return world;
 const migrated=registerSofiaAgencyIncome(world,worldId,world.city_sofia_career?.agency);
 const l=ledger(migrated,worldId,playerId);
 if(!l||!Number.isSafeInteger(l.sequence+1))return world;
 const entries={...l.entries},last=Math.floor(cityMs/businessDay)-1,allowances=new Map();
 let changed=migrated!==world;
 const insert=(who,id,amount,prior)=>{
  if(!residentKey(who)||amount<=0)return;
  if(!allowances.has(who))allowances.set(who,[]);
  allowances.get(who).push({id,amount,prior});
 };
 for(const [id,e] of Object.entries(entries)){
  const offer=cityBusinessListing(id);
  if(!commercial(offer)||!valid(e,cityMs))continue;
  const who=owner(l,e);
  const recovery=id==="bank"?readBankRecovery({world,worldId,cityMs}):null;
  const current=residentKey(who)&&(e.transferredAt??0)<=cityMs?bookBusinessDays(offer,e,last,recovery):e;
  if(current!==e){changed=true;entries[id]=current;}
  const kept=reserve(current);
  insert(l.ownerId,id,kept,true);
  insert(who,id,current.balance-kept,false);
 }
 let anyPaid=false;
 for(const [who,shares] of allowances){
  let left=pay(who,shares.reduce((n,x)=>n+x.amount,0),l.sequence+1);
  if(!(left>0))continue;
  anyPaid=true;
  for(const {id,amount,prior} of shares){
   if(!left)break;
   const e=entries[id],paid=Math.min(left,amount);
   entries[id]={...e,paid:e.paid+paid,balance:e.balance-paid,...(prior?{maxReserve:reserve(e)-paid}:{})};
   left-=paid;
  }
 }
 if(!changed&&!anyPaid)return world;
 return {...migrated,[field]:{...l,sequence:l.sequence+Number(anyPaid),entries}};
}
