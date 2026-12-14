import {businessMarket,cityBusinessListing} from "./business-market-catalog.js";
import {getCityLocation} from "../city-navigation.js";

export const businessOwnershipField="city_owned_businesses";
export const businessDay=86_400_000;
const maxMoney=1_000_000_000_000;
const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=maxMoney;
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8_640_000_000_000_000;
const field=businessOwnershipField;
const ledger=(world,worldId,playerId)=>{
 const value=world?.[field];
 if(value===undefined)return {worldId,ownerId:playerId,sequence:0,entries:{}};
 return value?.worldId===worldId&&value.ownerId===playerId&&Number.isSafeInteger(value.sequence)&&value.sequence>=0&&
   value.entries&&typeof value.entries==="object"&&!Array.isArray(value.entries)?value:null;
};
const commercial=listing=>listing?.kind==="business_purchase"&&!!getCityLocation(listing.locationId);
export function sofiaAgencyUnavailable(world,worldId){
 const state=world?.city_sofia_career;
 return state?.worldId===worldId&&(!!state.agency||state.pending?.listingId==="model-agency");
}
export function playerOwnedAgency(world,worldId){
 const l=ledger(world,worldId,world?.living_world_finance_player_id);
 const e=l?.entries?.["model-agency"];
 return e&&!e.transferredAt?e:null;
}
export function transferPlayerAgency(world,worldId,cityMs,receiptId){
 const l=ledger(world,worldId,world?.living_world_finance_player_id),e=playerOwnedAgency(world,worldId);
 if(!l||!valid(e,cityMs)||e.receiptId!==receiptId)return null;
 return {...world,[field]:{...l,entries:{...l.entries,"model-agency":{...e,transferredAt:cityMs}}}};
}
export function businessAvailability(world,worldId,playerId,listingId){
 const l=ledger(world,worldId,playerId),offer=cityBusinessListing(listingId);
 if(!l||!commercial(offer))return "business_unavailable";
 if(Object.hasOwn(l.entries,listingId))return "business_owned";
 // A pending gift owns/reserves the same operating business, not a second copy.
 if(listingId==="model-agency"&&sofiaAgencyUnavailable(world,worldId))return "business_unavailable";
 return null;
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
export function readCityBusinesses({world,worldId,playerId,cityMs}){
 const l=ledger(world,worldId,playerId);
 if(!l)return [];
 return Object.values(businessMarket).filter(commercial).map(offer=>{
  const e=Object.hasOwn(l.entries,offer.id)?l.entries[offer.id]:null;
  const owned=valid(e,cityMs)?{since:e.since,gross:e.gross,costs:e.costs,paid:e.paid,balance:e.balance,
    lastProfit:e.lastProfit,nextCloseAt:e.transferredAt?null:(e.through+2)*businessDay,transferred:!!e.transferredAt}:null;
  return {id:offer.id,name:offer.name,locationId:offer.locationId,price:offer.price,details:offer.details,
    dailyProfit:offer.turnover-offer.cost,owned,available:!businessAvailability(world,worldId,playerId,offer.id)};
 });
}
export function businessSettlementDue({world,worldId,cityMs}){
 if(!time(cityMs)||world?.city_clock?.paused===true||world?.city_clock?.manualPause===true)return false;
 const l=ledger(world,worldId,world?.living_world_finance_player_id);
 const wallet=world?.living_world_city_economy?.accounts?.find?.(a=>a.actorId===l?.ownerId);
 const canPay=wallet?.balance<maxMoney&&wallet?.earned<maxMoney;
 return !!l&&Object.values(l.entries).some(e=>valid(e,cityMs)&&
  (!e.transferredAt&&e.through<Math.floor(cityMs/businessDay)-1||canPay&&e.balance>0));
}
export function settleBusinessAccounts({world,worldId,playerId,cityMs,pay}){
 if(!businessSettlementDue({world,worldId,cityMs}))return world;
 const l=ledger(world,worldId,playerId);
 if(!l||!Number.isSafeInteger(l.sequence+1))return world;
 const entries={...l.entries},last=Math.floor(cityMs/businessDay)-1;
 let changed=false;
 for(const [id,e] of Object.entries(entries)){
  const offer=cityBusinessListing(id);
  if(!commercial(offer)||!valid(e,cityMs)||e.transferredAt||e.through>=last)continue;
  const first=e.through+1,days=last-e.through,weeks=Math.floor(days/7);
  let gross=0,costs=0;
  for(let i=0;i<7;i++){
   const line=netDay(offer,first+i),count=weeks+Number(i<days%7);
   gross+=line.gross*count;costs+=line.costs*count;
  }
  if(!money(e.gross+gross)||!money(e.costs+costs)||!money(e.balance+gross-costs))continue;
  const day=netDay(offer,last);
  entries[id]={...e,through:last,gross:e.gross+gross,costs:e.costs+costs,
   balance:e.balance+gross-costs,lastProfit:day.gross-day.costs};
  changed=true;
 }
 const due=Object.values(entries).filter(e=>valid(e,cityMs)).reduce((n,e)=>n+e.balance,0);
 const transfer=pay(due,l.sequence+1);
 if(!changed&&!transfer)return world;
 let left=transfer?.amount??0;
 if(left>0)for(const [id,e] of Object.entries(entries)){
  if(!valid(e,cityMs))continue;
  const paid=Math.min(left,e.balance);
  if(paid){entries[id]={...e,paid:e.paid+paid,balance:e.balance-paid};left-=paid;}
 }
 return {...world,[field]:{...l,sequence:l.sequence+Number(!!transfer),entries},
   ...(transfer?{living_world_city_economy:transfer.state}:{})};
}
