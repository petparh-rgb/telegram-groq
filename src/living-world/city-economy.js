import {cityBankRecoveryCapital} from "./bank-recovery.js";
import {settleBusinessAccounts} from "./city-business-ownership.js";
import {cityBusinessListing} from "./business-market-catalog.js";
// Fictional currency only. The wallet ledger is authoritative; proposed
// purchases are attempts, and an event alone does not establish payment.
import {getCityRoutine} from "../city-routines.js";
import {cityEntryAllowed} from "./city-conditions.js";
import {projectWorldLocation} from "../city-world-location.js";
import {getCityLocation} from "../city-navigation.js";
import {createHash} from "node:crypto";
import {capitalizationAnniversary,dueCapitalizationMonths,maxCapitalizationSetting,MAX_MONTHLY_RETURN,validCapitalizationMonth} from "./max-capitalization.js";
import {CITY_COAST_VOUCHER} from "./vacation-config.js";
const DAY=86400000,OPENING=5000,WAGE=1500,MAX=100,KEEP=40,LIMIT=1000000000000;
export const MAX_IMBA_CAPITAL=100000000;
export const MAX_OWNER_WEALTH=10000000000;
import {CITY_PRICE_LIST,CITY_VENUES as venues,CITY_CATALOG,ONLINE_STORES,isOnlineStore,catalogPurchaseAllowed,cityInstantGiftStore} from "./city-catalog.js";
export {CITY_PRICE_LIST};
import {taxiFare,validTransportRoute} from "./transport-route.js";
import {isAssetSku,isAssetService} from "./property-assets.js";
const assetIdValid=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=LIMIT;
const adult=c=>key(String(c?.id??""))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120&&!["макс","max"].includes(String(c.name??"").trim().toLocaleLowerCase("ru-RU"));
const eventKey=(v,w)=>typeof v==="string"&&v.startsWith("worldlife:"+w+":")&&v.length<=300;
const txId=(w,a,e)=>createHash("sha256").update(JSON.stringify([w,a,e])).digest("hex").slice(0,32);
const day=at=>Math.floor(at/DAY);
const init=id=>({actorId:id,balance:OPENING,earned:0,spent:0,lastIncomeDay:null,lastRealAt:null,journal:[]});
export function readEconomyAccounts(previous,w,realMs){
 if(previous==null)return [];
 if(previous.version!==1||previous.worldId!==w||!Array.isArray(previous.accounts)||previous.accounts.length>MAX)return null;
 const seen=new Set(),used=new Set(),rows=[];
 for(const a of previous.accounts){
  if(!key(a?.actorId)||seen.has(a.actorId)||![a.balance,a.earned,a.spent].every(money)||![a.incoming??0,a.outgoing??0].every(money)||![0,MAX_IMBA_CAPITAL].includes(a.imbaCapital??0)||!money(a.ownerWealthGrant??0)||(a.ownerWealthGrant??0)>MAX_OWNER_WEALTH||!money(a.ownerCeilingGrant??0)||a.balance!==OPENING+(a.imbaCapital??0)+(a.ownerWealthGrant??0)+(a.ownerCeilingGrant??0)+a.earned-a.spent+(a.incoming??0)-(a.outgoing??0)||
   !(a.playerSequence===undefined||Number.isSafeInteger(a.playerSequence)&&a.playerSequence>=0)||
   !(a.capitalizationStartedAt===undefined&&a.capitalizedMonths===undefined||time(a.capitalizationStartedAt)&&validCapitalizationMonth(a.capitalizedMonths)&&a.capitalizedMonths>0)||
   !(a.lastIncomeDay===null||Number.isSafeInteger(a.lastIncomeDay)&&a.lastIncomeDay>=0)||
   !(a.lastRealAt===null||time(a.lastRealAt)&&a.lastRealAt<=realMs)||!Array.isArray(a.journal)||a.journal.length>KEEP)return null;
  let last=-1,earned=0,spent=0,incoming=0,outgoing=0,capital=0,ownerWealth=0,ceilingGrant=0,lastDay=null,lastCapitalMonth=0;
  for(const t of a.journal){
   if(!t||!eventKey(t.eventKey,w)||used.has(t.eventKey)||t.id!==txId(w,a.actorId,t.eventKey)||!time(t.realAt)||t.realAt<=last||t.realAt>realMs||!time(t.cityAt)||!money(t.amount)||!money(t.balanceAfter))return null;
   if(t.kind==="income"){
    if(t.category!=="work"||t.amount!==WAGE||lastDay!==null&&day(t.cityAt)<=lastDay)return null;
    earned+=t.amount;lastDay=day(t.cityAt);
   }else if(t.kind==="interest"&&t.category==="monthly_capitalization"){
    if(!time(a.capitalizationStartedAt)||!validCapitalizationMonth(t.month)||t.month<=lastCapitalMonth||
       t.month>a.capitalizedMonths||t.cityAt!==capitalizationAnniversary(a.capitalizationStartedAt,t.month)||
       t.eventKey!=="worldlife:"+w+":max-interest:"+a.actorId+":"+a.capitalizationStartedAt+":"+t.month||
       t.amount<=0||t.amount>Math.round((t.balanceAfter-t.amount)*MAX_MONTHLY_RETURN))return null;
    earned+=t.amount;lastCapitalMonth=t.month;
   }else if(t.kind==="business_income"&&t.category==="business_profit"&&t.amount>0&&
       Number.isSafeInteger(t.settlement)&&t.settlement>0&&
       t.eventKey==="worldlife:"+w+":business-profit:"+a.actorId+":"+t.settlement){earned+=t.amount;}
   else if(t.kind==="capital"&&t.category==="imba"&&t.amount===MAX_IMBA_CAPITAL&&t.eventKey==="worldlife:"+w+":max-imba:"+a.actorId&&capital===0){capital+=t.amount;}
   else if(t.kind==="capital"&&t.category==="owner_wealth"&&t.amount>0&&t.amount===a.ownerWealthGrant&&t.balanceAfter===MAX_OWNER_WEALTH&&t.eventKey==="worldlife:"+w+":max-owner-wealth:"+a.actorId&&ownerWealth===0){ownerWealth=t.amount;}
   else if(t.kind==="capital"&&t.category==="owner_ceiling"&&t.amount>0&&t.amount===a.ownerCeilingGrant&&t.balanceAfter===LIMIT&&t.eventKey==="worldlife:"+w+":max-owner-ceiling:"+a.actorId&&ceilingGrant===0){ceilingGrant=t.amount;}
   else if(t.kind==="purchase"&&Object.hasOwn(CITY_PRICE_LIST,t.category)&&t.amount===CITY_PRICE_LIST[t.category]&&venues[t.category].includes(t.locationId)&&(!isAssetService(t.category)||assetIdValid(t.assetId))){spent+=t.amount;}
   else if(["business_purchase","foundation_endowment"].includes(t.kind)&&
    t.category===t.listingId&&cityBusinessListing(t.listingId)?.kind===t.kind&&
    t.amount===cityBusinessListing(t.listingId).price&&key(t.recipientId)&&
    t.eventKey==="worldlife:"+w+":business:"+t.listingId){spent+=t.amount;}
   else if(t.kind==="bank_investment"&&t.category==="bank_recovery"&&assetIdValid(t.saleReceiptId)&&
    t.amount===cityBankRecoveryCapital&&t.eventKey==="worldlife:"+w+":bank-recovery:"+t.saleReceiptId){spent+=t.amount;}
   else if(t.kind==="project_grant"&&t.category==="project_grant"&&assetIdValid(t.grantId)&&t.amount>0&&t.eventKey==="worldlife:"+w+":player-project-grant:"+t.grantId){spent+=t.amount;}
   else if(t.kind==="purchase_cart"&&t.category==="cart"&&validCartReceipt(t)&&(!Object.hasOwn(t,"beneficiaryId")||key(t.beneficiaryId)&&t.beneficiaryId!==a.actorId&&/^[a-f0-9]{32}$/.test(t.requestId||""))){spent+=t.amount;}
   else if(t.kind==="taxi"&&t.category==="taxi_fare"&&assetIdValid(t.rideId)&&t.eventKey==="worldlife:"+w+":taxi:"+t.rideId&&Array.isArray(t.route)&&validTransportRoute(t.route,t.route[0],t.route.at(-1),t.cityAt)&&t.amount===taxiFare(t.route.length-1)){spent+=t.amount;}
   else if(["transfer_in","transfer_out"].includes(t.kind)&&t.category==="transfer"&&t.amount>0&&key(t.counterpartyId)&&t.counterpartyId!==a.actorId&&/^[a-f0-9]{32}$/.test(t.transferId||"")){if(t.kind==="transfer_in")incoming+=t.amount;else outgoing+=t.amount;}
   else return null;
   if(last>=0){
    const prev=a.journal[a.journal.indexOf(t)-1];
    if(t.balanceAfter!==prev.balanceAfter+(["income","interest","business_income","transfer_in","capital"].includes(t.kind)?t.amount:-t.amount))return null;
   }
   used.add(t.eventKey);last=t.realAt;
  }
  if(capital>(a.imbaCapital??0)||ownerWealth>(a.ownerWealthGrant??0)||ceilingGrant>(a.ownerCeilingGrant??0)||earned>a.earned||spent>a.spent||incoming>(a.incoming??0)||outgoing>(a.outgoing??0)||lastDay!==null&&lastDay!==a.lastIncomeDay||a.journal.length&&(a.journal.at(-1).balanceAfter!==a.balance||last!==a.lastRealAt)||!a.journal.length&&((a.imbaCapital??0)!==0||(a.ownerWealthGrant??0)!==0||(a.ownerCeilingGrant??0)!==0||a.earned!==0||a.spent!==0||(a.incoming??0)!==0||(a.outgoing??0)!==0||a.lastRealAt!==null||a.lastIncomeDay!==null))return null;
  seen.add(a.actorId);rows.push({...a,journal:a.journal.map(t=>({...t}))});
 }
 const sum=(field)=>rows.reduce((n,a)=>n+(a[field]??0),0);
 if(sum("incoming")!==sum("outgoing"))return null;
 return rows;
}
export function readEconomyHints({previous,characters,worldId,realMs,occupiedIds=[]}={}){
 if(!key(worldId)||!time(realMs)||!Array.isArray(characters)||!Array.isArray(occupiedIds))return {wallets:[],prices:CITY_PRICE_LIST};
 const rows=readEconomyAccounts(previous,worldId,realMs),blocked=new Set(occupiedIds.map(String));
 if(!rows)return {wallets:[],prices:CITY_PRICE_LIST};
 const wallets=characters.filter(adult).filter(c=>!blocked.has(String(c.id))).slice(0,MAX).map(c=>{
  const a=rows.find(x=>x.actorId===String(c.id))||init(String(c.id));
  return {actor_id:a.actorId,balance:a.balance,earned:a.earned,spent:a.spent,incoming:a.incoming??0,outgoing:a.outgoing??0,last_income_day:a.lastIncomeDay,affordable:Object.keys(CITY_PRICE_LIST).filter(k=>CITY_PRICE_LIST[k]<=a.balance),recent:a.journal.slice(-4).map(t=>({kind:t.kind,category:t.category,amount:t.amount,balance_after:t.balanceAfter}))};
 });
 return {currency:"city_credits",opening_balance:OPENING,work_income:WAGE,prices:CITY_PRICE_LIST,venues,online_stores:ONLINE_STORES,wallets};
}
export function advanceEconomy({previous,characters,worldId,cityMs,realMs,realStart,occupiedIds=[],proposals,savedRows,runKey,eventCityAt,conditionsEnabled=false,world,requirePresence=false}={}){
 if(!key(worldId)||!time(cityMs)||!time(realMs)||!time(realStart)||realStart>realMs||!Array.isArray(characters)||!Array.isArray(occupiedIds))return previous;
 const rows=readEconomyAccounts(previous,worldId,realMs);
 if(!rows)return previous;
 const accounts=new Map(rows.map(a=>[a.actorId,a])),roster=new Map(characters.filter(adult).map(c=>[String(c.id),c])),blocked=new Set(occupiedIds.map(String));
 for(const id of roster.keys())if(!blocked.has(id)&&!accounts.has(id)&&accounts.size<MAX)accounts.set(id,init(id));
 const used=new Set(rows.flatMap(a=>a.journal.map(t=>t.eventKey)));
 const events=Array.isArray(savedRows)&&typeof runKey==="string"&&runKey.startsWith("worldlife:"+worldId+":")?savedRows.slice(0,24):[];
 const candidates=[];
 for(const p of Array.isArray(proposals)?proposals.slice(0,12):[]){
  const id=p?.actor_id;
  if(!accounts.has(id)||!roster.has(id)||blocked.has(id)||!["income","purchase"].includes(p.kind)||typeof p.event_description!=="string"||!p.event_description.trim())continue;
  const matches=events.filter(e=>e?.world_id===worldId&&e.event_type==="offscreen"&&eventKey(e.event_key,worldId)&&e.event_key.startsWith(runKey+":event:")&&e.description===p.event_description.trim()&&Array.isArray(e.participant_ids)&&e.participant_ids.length===1&&e.participant_ids[0]===id&&Array.isArray(e.known_by)&&e.known_by.length===1&&e.known_by[0]===id&&Date.parse(e.occurred_at)>=realStart&&Date.parse(e.occurred_at)<=realMs);
  if(matches.length!==1)continue;
  const e=matches[0],at=Date.parse(e.occurred_at),ct=typeof eventCityAt==="function"?eventCityAt(at):NaN;
  if(!time(ct)||ct>cityMs)continue;
  candidates.push({p,e,at,ct});
 }
 candidates.sort((a,b)=>a.at-b.at||a.e.event_key.localeCompare(b.e.event_key));
 let added=0;
 for(const {p,e,at,ct} of candidates){
  if(added>=4)break;
  // Ambiguous labels for the same event are not authorized.
  if(used.has(e.event_key)||candidates.filter(x=>x.e.event_key===e.event_key).length!==1)continue;
  const a=accounts.get(p.actor_id);
  if(a.lastRealAt!==null&&at<=a.lastRealAt)continue;
  let amount,category,locationId;
  if(p.kind==="income"){
   const routine=getCityRoutine(roster.get(a.actorId),new Date(ct));
   if(p.category!=="work"||!routine||!["Рабочие дела","Работа в зале"].includes(routine.activity)||a.lastIncomeDay!==null&&day(ct)<=a.lastIncomeDay)continue;
   amount=WAGE;category="work";
   if(!money(a.earned+amount)||!money(a.balance+amount))continue;
   a.earned+=amount;a.balance+=amount;a.lastIncomeDay=day(ct);
  }else{
   category=p.category;locationId=p.location_id;
   const place=getCityLocation(locationId)?.parent??locationId;
   if(a.journal.some(t=>t.kind==="purchase"&&t.eventKey.startsWith("worldlife:"+worldId+":resident-wallet-arrival:")&&
      (getCityLocation(t.locationId)?.parent??t.locationId)===place&&day(t.cityAt)===day(ct)&&t.category===category))continue;
   if(!catalogPurchaseAllowed(category,locationId,ct,{adult:true})||conditionsEnabled&&!isOnlineStore(locationId)&&!cityEntryAllowed(worldId,locationId,ct))continue;
   if(requirePresence&&!isOnlineStore(locationId)){
    const pos=projectWorldLocation({world_state:world},a.actorId,new Date(at));
    if(!pos||at-Date.parse(pos.observedAt)>30*60000||!(pos.locationId===locationId||getCityLocation(pos.locationId)?.parent===locationId))continue;
   }
   if(isAssetService(category)&&!assetIdValid(p.asset_id))continue;
   amount=CITY_PRICE_LIST[category];
   if(amount>a.balance||!money(a.spent+amount))continue;
   a.spent+=amount;a.balance-=amount;
  }
  a.lastRealAt=at;a.journal.push({id:txId(worldId,a.actorId,e.event_key),eventKey:e.event_key,kind:p.kind,category,amount,balanceAfter:a.balance,realAt:at,cityAt:ct,...(locationId?{locationId}:{}) ,...(isAssetService(category)?{assetId:p.asset_id}:{})});
  a.journal=a.journal.slice(-KEEP);used.add(e.event_key);added++;
 }
 return {version:1,worldId,accounts:[...accounts.values()].sort((a,b)=>a.actorId.localeCompare(b.actorId))};
}

// Pure, explicit player checkout for a future authenticated server adapter.
// The adapter must supply the actual world/player/position and monotonic
// request sequence, under the same world lock as NPC economy commits.
// Never call this from model output or a client-supplied identity/position.
export function applyPlayerPurchase({previous,characters,worldId,playerId,cityMs,realMs,sequence,sku,storeId,confirmedLocationId,conditionsEnabled=false}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!key(worldId)||!key(playerId)||!time(cityMs)||!time(realMs)||!Number.isSafeInteger(sequence)||sequence<1||!Array.isArray(characters))return fail("invalid_request");
 const matches=characters.filter(c=>String(c?.id??"")===playerId&&["макс","max"].includes(String(c.name??"").trim().toLocaleLowerCase("ru-RU"))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120);
 if(matches.length!==1)return fail("player_unconfirmed");
 if(!catalogPurchaseAllowed(sku,storeId,cityMs,{adult:true})||isAssetSku(sku)||isAssetService(sku))return fail("item_unavailable");
 if(!isOnlineStore(storeId)&&(storeId!==confirmedLocationId||conditionsEnabled&&!cityEntryAllowed(worldId,storeId,cityMs)))return fail("venue_unavailable");
 const rows=readEconomyAccounts(previous,worldId,realMs);
 if(!rows)return fail("invalid_ledger");
 let a=rows.find(x=>x.actorId===playerId);
 if(!a){if(rows.length>=MAX)return fail("account_limit");a=init(playerId);rows.push(a);}
 const lastSequence=a.playerSequence??0;
 if(!Number.isSafeInteger(lastSequence)||lastSequence<0||sequence!==lastSequence+1||a.lastRealAt!==null&&realMs<=a.lastRealAt)return fail("stale_request");
 const amount=CITY_CATALOG[sku].price;
 if(amount>a.balance||!money(a.spent+amount))return fail("insufficient_funds");
 const e="worldlife:"+worldId+":player-purchase:"+sequence;
 const receipt={id:txId(worldId,playerId,e),eventKey:e,kind:"purchase",category:sku,amount,balanceAfter:a.balance-amount,realAt:realMs,cityAt:cityMs,locationId:storeId};
 a.balance-=amount;a.spent+=amount;a.lastRealAt=realMs;a.playerSequence=sequence;a.journal=[...a.journal,receipt].slice(-KEEP);
 return {ok:true,receipt,state:{version:1,worldId,accounts:rows.sort((a,b)=>a.actorId.localeCompare(b.actorId))}};
}

// Explicit player-originated transfer, not autonomous gifting or consent.
// Both sides are returned in one new world-state value; adapter must commit
// atomically under world lock, never as two independent writes.
export function applyPlayerTransfer({previous,characters,worldId,playerId,recipientId,amount,cityMs,realMs,sequence}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!key(worldId)||!key(playerId)||!key(recipientId)||playerId===recipientId||!time(cityMs)||!time(realMs)||!Number.isSafeInteger(sequence)||sequence<1||!money(amount)||amount<1||!Array.isArray(characters))return fail("invalid_request");
 const player=characters.filter(c=>String(c?.id??"")===playerId&&["макс","max"].includes(String(c.name??"").trim().toLocaleLowerCase("ru-RU"))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120);
 const recipient=characters.filter(c=>adult(c)&&String(c.id)===recipientId);
 if(player.length!==1||recipient.length!==1)return fail("participant_unconfirmed");
 const rows=readEconomyAccounts(previous,worldId,realMs);
 if(!rows)return fail("invalid_ledger");
 const a=rows.find(x=>x.actorId===playerId)||init(playerId),b=rows.find(x=>x.actorId===recipientId)||init(recipientId);
 if(rows.length+Number(!rows.includes(a))+Number(!rows.includes(b))>MAX)return fail("account_limit");
 if(sequence!==(a.playerSequence??0)+1||[a,b].some(x=>x.lastRealAt!==null&&realMs<=x.lastRealAt))return fail("stale_request");
 if(amount>a.balance||!money(b.balance+amount)||!money((a.outgoing??0)+amount)||!money((b.incoming??0)+amount))return fail("insufficient_funds_or_limit");
 const prefix="worldlife:"+worldId+":player-transfer:"+sequence;
 const transferId=txId(worldId,playerId,prefix);
 a.balance-=amount;b.balance+=amount;a.outgoing=(a.outgoing??0)+amount;b.incoming=(b.incoming??0)+amount;a.playerSequence=sequence;
 const receipt=(account,other,kind,suffix)=>({id:txId(worldId,account.actorId,prefix+suffix),eventKey:prefix+suffix,kind,category:"transfer",amount,balanceAfter:account.balance,realAt:realMs,cityAt:cityMs,counterpartyId:other.actorId,transferId});
 const debit=receipt(a,b,"transfer_out",":out"),credit=receipt(b,a,"transfer_in",":in");
 for(const [account,tx] of [[a,debit],[b,credit]]){account.lastRealAt=realMs;account.journal=[...account.journal,tx].slice(-KEEP);if(!rows.includes(account))rows.push(account);}
 return {ok:true,receipt:debit,state:{version:1,worldId,accounts:rows.sort((x,y)=>x.actorId.localeCompare(y.actorId))}};
}
export function readPlayerWallet({previous,characters,worldId,playerId,realMs}={}){
 if(!key(worldId)||!key(playerId)||!time(realMs)||!Array.isArray(characters)||!characters.some(c=>String(c?.id??"")===playerId&&["макс","max"].includes(String(c.name??"").trim().toLocaleLowerCase("ru-RU"))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120))return null;
 const rows=readEconomyAccounts(previous,worldId,realMs);
 if(!rows)return null;
 const a=rows.find(x=>x.actorId===playerId)||init(playerId);
 return {actorId:playerId,balance:a.balance,imbaEnabled:a.imbaCapital===MAX_IMBA_CAPITAL,imbaCapital:a.imbaCapital??0,spent:a.spent,earned:a.earned,incoming:a.incoming??0,outgoing:a.outgoing??0,nextSequence:(a.playerSequence??0)+1,journal:a.journal.map(t=>({...t}))};
}

// All lines and shipping are paid in one receipt or none. Prices are
// computed from the server-owned immutable catalog, never from the client.
export function quoteCityCart({lines,storeId,cityMs,instantGift=false}={}){
 if(!Array.isArray(lines)||lines.length<1||lines.length>12)return null;
 const seen=new Set(),out=[];
 for(const x of lines){
  if(typeof x?.sku!=="string"||seen.has(x.sku)||x.sku==="delivery"||!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>5||!catalogPurchaseAllowed(x.sku,storeId,cityMs,{adult:true}))return null;
  seen.add(x.sku);out.push({sku:x.sku,quantity:x.quantity,unitPrice:CITY_PRICE_LIST[x.sku]});
 }
 if(out.some(x=>x.sku===CITY_COAST_VOUCHER&&x.quantity!==1))return null;
 const special=out.filter(x=>isAssetSku(x.sku)||isAssetService(x.sku));
 if(special.length&&(out.length!==1||special[0].quantity!==1))return null;
 if(instantGift&&(out.length!==1||out[0].quantity!==1||cityInstantGiftStore(out[0].sku)!==storeId))return null;
 const shipping=!instantGift&&["online_market","online_intimate"].includes(storeId)?CITY_PRICE_LIST.delivery:0;
 const total=out.reduce((s,x)=>s+x.quantity*x.unitPrice,shipping);
 return money(total)&&total>0?{lines:out,shipping,total}:null;
}
function validCartReceipt(t){
 if(Object.hasOwn(t,"instantGift")&&(t.instantGift!==true||!key(t.beneficiaryId)))return false;
 const q=quoteCityCart({lines:t.lines,storeId:t.locationId,cityMs:t.cityAt,instantGift:t.instantGift===true});
 return q&&t.amount===q.total&&t.shipping===q.shipping&&t.lines.every((line,i)=>line.sku===q.lines[i].sku&&line.quantity===q.lines[i].quantity&&line.unitPrice===q.lines[i].unitPrice)&&(!q.lines.some(x=>isAssetService(x.sku))||assetIdValid(t.assetId));
}
export function applyPlayerCart({previous,characters,worldId,playerId,cityMs,realMs,sequence,lines,storeId,confirmedLocationId,conditionsEnabled=false,beneficiaryId,requestId,assetId,instantGift=false}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!key(worldId)||!key(playerId)||!time(cityMs)||!time(realMs)||!Number.isSafeInteger(sequence)||sequence<1||!Array.isArray(characters))return fail("invalid_request");
 const player=characters.filter(c=>String(c?.id??"")===playerId&&["макс","max"].includes(String(c.name??"").trim().toLocaleLowerCase("ru-RU"))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120);
 if(player.length!==1)return fail("player_unconfirmed");
 if(!isOnlineStore(storeId)&&(storeId!==confirmedLocationId||conditionsEnabled&&!cityEntryAllowed(worldId,storeId,cityMs)))return fail("venue_unavailable");
 if(instantGift&&beneficiaryId===undefined)return fail("beneficiary_unconfirmed");
 const q=quoteCityCart({lines,storeId,cityMs,instantGift});
 if(!q)return fail("invalid_cart");
 if(q.lines.some(x=>isAssetService(x.sku))&&!assetIdValid(assetId))return fail("asset_unconfirmed");
 if(beneficiaryId!==undefined&&(!key(beneficiaryId)||beneficiaryId===playerId||!/^[a-f0-9]{32}$/.test(requestId||"")||characters.filter(c=>adult(c)&&String(c.id)===beneficiaryId).length!==1))return fail("beneficiary_unconfirmed");
 const rows=readEconomyAccounts(previous,worldId,realMs);
 if(!rows)return fail("invalid_ledger");
 let a=rows.find(x=>x.actorId===playerId);
 if(!a){if(rows.length>=MAX)return fail("account_limit");a=init(playerId);rows.push(a);}
 if(sequence!==(a.playerSequence??0)+1||a.lastRealAt!==null&&realMs<=a.lastRealAt)return fail("stale_request");
 if(q.total>a.balance||!money(a.spent+q.total))return fail("insufficient_funds");
 const e="worldlife:"+worldId+":player-cart:"+sequence;
 const receipt={id:txId(worldId,playerId,e),eventKey:e,kind:"purchase_cart",category:"cart",amount:q.total,balanceAfter:a.balance-q.total,realAt:realMs,cityAt:cityMs,locationId:storeId,lines:q.lines,shipping:q.shipping,...(assetId?{assetId}:{}),...(beneficiaryId===undefined?{}:{beneficiaryId,requestId}),...(instantGift?{instantGift:true}:{})};
 a.balance-=q.total;a.spent+=q.total;a.lastRealAt=realMs;a.playerSequence=sequence;a.journal=[...a.journal,receipt].slice(-KEEP);
 return {ok:true,receipt,state:{version:1,worldId,accounts:rows.sort((a,b)=>a.actorId.localeCompare(b.actorId))}};
}

// One-time, explicitly authorized fictional wealth grant. Server adapter must
// establish the world and player identity from trusted state. Not an NPC action.
export function enableMaxImba({previous,characters,worldId,playerId,cityMs,realMs,sequence}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!key(worldId)||!key(playerId)||!time(cityMs)||!time(realMs)||!Number.isSafeInteger(sequence)||sequence<1||!Array.isArray(characters))return fail("invalid_request");
 const players=characters.filter(c=>String(c?.id??"")===playerId&&["макс","max"].includes(String(c.name??"").trim().toLocaleLowerCase("ru-RU"))&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120);
 if(players.length!==1)return fail("player_unconfirmed");
 const rows=readEconomyAccounts(previous,worldId,realMs);
 if(!rows)return fail("invalid_ledger");
 let a=rows.find(x=>x.actorId===playerId);
 if(!a){if(rows.length>=MAX)return fail("account_limit");a=init(playerId);rows.push(a);}
 if(a.imbaCapital===MAX_IMBA_CAPITAL)return fail("already_enabled");
 if(sequence!==(a.playerSequence??0)+1||a.lastRealAt!==null&&realMs<=a.lastRealAt)return fail("stale_request");
 if(!money(a.balance+MAX_IMBA_CAPITAL))return fail("balance_limit");
 const e="worldlife:"+worldId+":max-imba:"+playerId;
 a.balance+=MAX_IMBA_CAPITAL;a.imbaCapital=MAX_IMBA_CAPITAL;a.playerSequence=sequence;a.lastRealAt=realMs;
 const receipt={id:txId(worldId,playerId,e),eventKey:e,kind:"capital",category:"imba",amount:MAX_IMBA_CAPITAL,balanceAfter:a.balance,realAt:realMs,cityAt:cityMs};
 a.journal=[...a.journal,receipt].slice(-KEEP);
 return {ok:true,receipt,state:{version:1,worldId,accounts:rows.sort((a,b)=>a.actorId.localeCompare(b.actorId))}};
}

// Trusted transport service only. The caller must commit this debit together
// with a dispatched ride in the same world lock. Never expose as NPC tool.
export function debitTaxiFare({previous,characters,worldId,payerId,rideId,route,cityMs,realMs}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!key(worldId)||!key(payerId)||!assetIdValid(rideId)||!time(cityMs)||!time(realMs)||!Array.isArray(route)||!validTransportRoute(route,route[0],route.at(-1),cityMs)||!Array.isArray(characters)||characters.filter(c=>String(c?.id??"")===payerId&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120).length!==1)return fail("invalid_taxi");
 const rows=readEconomyAccounts(previous,worldId,realMs);
 if(!rows)return fail("invalid_ledger");
 let a=rows.find(x=>x.actorId===payerId);
 if(!a){if(rows.length>=MAX)return fail("account_limit");a=init(payerId);rows.push(a);}
 const e="worldlife:"+worldId+":taxi:"+rideId,amount=taxiFare(route.length-1);
 if(a.lastRealAt!==null&&realMs<=a.lastRealAt||rows.some(x=>x.journal.some(t=>t.eventKey===e)))return fail("stale_request");
 if(amount>a.balance||!money(a.spent+amount))return fail("insufficient_funds");
 const receipt={id:txId(worldId,payerId,e),eventKey:e,kind:"taxi",category:"taxi_fare",rideId,route:[...route],amount,balanceAfter:a.balance-amount,realAt:realMs,cityAt:cityMs};
 a.balance-=amount;a.spent+=amount;a.lastRealAt=realMs;a.journal=[...a.journal,receipt].slice(-KEEP);
 return {ok:true,receipt,state:{version:1,worldId,accounts:rows.sort((a,b)=>a.actorId.localeCompare(b.actorId))}};
}

// A purchase is a debit to the business market, not a transfer into
// the recipient’s pocket. The ownership ledger commits in the same snapshot.
export function debitPlayerBusiness({previous,characters,worldId,playerId,listingId,recipientId,cityMs,realMs,sequence}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 const listing=cityBusinessListing(listingId);
 if(!listing||!key(recipientId)||!time(cityMs)||!Number.isSafeInteger(sequence)||
    !(recipientId===playerId&&listing.kind==="business_purchase"||
      Array.isArray(characters)&&characters.some(c=>String(c.id)===recipientId&&adult(c))))return fail("invalid_request");
 const wallet=readPlayerWallet({previous,characters,worldId,playerId,realMs});
 if(wallet&&listing.price>wallet.balance)return fail("insufficient_funds");
 const rows=readEconomyAccounts(previous,worldId,realMs),a=rows?.find(x=>x.actorId===playerId);
 const e="worldlife:"+worldId+":business:"+listingId;
 if(!a||!wallet||sequence!==wallet.nextSequence||a.lastRealAt!==null&&realMs<=a.lastRealAt||
    a.journal.some(t=>t.eventKey===e))return fail("stale_request");
 const amount=listing.price;
 if(amount>a.balance||!money(a.spent+amount))return fail("insufficient_funds");
 const receipt={id:txId(worldId,playerId,e),eventKey:e,kind:listing.kind,category:listingId,listingId,recipientId,
  amount,balanceAfter:a.balance-amount,realAt:realMs,cityAt:cityMs};
 a.balance-=amount;a.spent+=amount;a.lastRealAt=realMs;a.playerSequence=sequence;a.journal=[...a.journal,receipt].slice(-KEEP);
 return {ok:true,receipt,state:{version:1,worldId,accounts:rows}};
}

// Applies a confirmed, fixed-price project contribution to a reserved
// project budget, not to the representative's personal account.
export function debitPlayerBankRecovery({previous,characters,worldId,playerId,saleReceiptId,cityMs,realMs,sequence}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!assetIdValid(saleReceiptId)||!time(cityMs)||!Number.isSafeInteger(sequence))return fail("invalid_request");
 const wallet=readPlayerWallet({previous,characters,worldId,playerId,realMs});
 const rows=readEconomyAccounts(previous,worldId,realMs),a=rows?.find(x=>x.actorId===playerId);
 const e="worldlife:"+worldId+":bank-recovery:"+saleReceiptId,amount=cityBankRecoveryCapital;
 if(!a||!wallet||sequence!==wallet.nextSequence||a.lastRealAt!==null&&realMs<=a.lastRealAt||
    a.journal.some(t=>t.eventKey===e))return fail("stale_request");
 if(amount>a.balance||!money(a.spent+amount))return fail("insufficient_funds");
 const receipt={id:txId(worldId,playerId,e),eventKey:e,kind:"bank_investment",category:"bank_recovery",saleReceiptId,
  amount,balanceAfter:a.balance-amount,realAt:realMs,cityAt:cityMs};
 a.balance-=amount;a.spent+=amount;a.lastRealAt=realMs;a.playerSequence=sequence;a.journal=[...a.journal,receipt].slice(-KEEP);
 return {ok:true,receipt,state:{version:1,worldId,accounts:rows}};
}
export function debitPlayerProjectGrant({previous,characters,worldId,playerId,grantId,amount,cityMs,realMs,sequence}={}){
 const fail=reason=>({ok:false,reason,state:previous});
 if(!assetIdValid(grantId)||!time(cityMs)||!money(amount)||amount<1||!Number.isSafeInteger(sequence))return fail("invalid_request");
 const wallet=readPlayerWallet({previous,characters,worldId,playerId,realMs});
 if(!wallet?.imbaEnabled)return fail("project_request_unavailable");
 const rows=readEconomyAccounts(previous,worldId,realMs),a=rows?.find(x=>x.actorId===playerId);
 const e="worldlife:"+worldId+":player-project-grant:"+grantId;
 if(!a||sequence!==wallet.nextSequence||a.lastRealAt!==null&&realMs<=a.lastRealAt||
    a.journal.some(t=>t.eventKey===e))return fail("stale_request");
 if(amount>a.balance||!money(a.spent+amount))return fail("insufficient_funds");
 const receipt={id:txId(worldId,playerId,e),eventKey:e,kind:"project_grant",category:"project_grant",grantId,
  amount,balanceAfter:a.balance-amount,realAt:realMs,cityAt:cityMs};
 a.balance-=amount;a.spent+=amount;a.lastRealAt=realMs;a.playerSequence=sequence;a.journal=[...a.journal,receipt].slice(-KEEP);
 return {ok:true,receipt,state:{version:1,worldId,accounts:rows}};
}

// Provider-independent purchases are tied to a confirmed arrival. A route,
// schedule or origin alone never bills anyone.
const venuePurchases={
 cafe:["tea","coffee","dessert","espresso","croissant"],
 restaurant:["meal","pasta","dinner","dessert"],
 mall:["groceries","cosmetics","book","clothing","shoes"],
 gym:["water","gym_pass","trainer_session"],
 nightclub:["club_entry","club_drink"], park:["water","snack","bike_rental"],
 waterfront:["water","snack","bike_rental"],
};
const workActivity=/рабоч[а-я]*|работ[а-я]*|смен[а-я]*|при[её]м|обслужива|консультир|выступа|выступлен|репетиц|дежур|касс|ресепшен|редакци/iu;
export function advanceResidentWallets({world,worldId,characters,cityMs,realMs}={}){
 const previous=world?.living_world_city_economy;
 const original=readEconomyAccounts(previous,worldId,realMs);
 if(!world||!key(worldId)||!time(realMs)||!time(cityMs)||!original||!Array.isArray(characters))return null;
 const roster=new Map(characters.filter(adult).map(c=>[String(c.id),c]));
 const accounts=new Map(original.map(a=>[a.actorId,a]));
 let changed=false;
 // Keep one account slot for the world-scoped player even in a full city.
 for(const id of roster.keys())if(!accounts.has(id)&&accounts.size<MAX-1+Number(original.some(a=>a.actorId===world.living_world_finance_player_id))){accounts.set(id,init(id));changed=true;}
 const execution=world.living_world_execution,journal=Array.isArray(execution?.journal)?execution.journal:[];
 const cursor=world.living_world_wallet_arrival_cursor;
 const maxRev=Number.isSafeInteger(execution?.revision)?execution.revision:0;
 if(!maxRev||cursor===maxRev)return changed?{state:{version:1,worldId,accounts:[...accounts.values()]}}:null;
 const seen=new Set(),after=Number.isSafeInteger(cursor)&&cursor>=0&&cursor<=maxRev?cursor:0;
 for(const v of journal.slice(-128)){
  const observed=Date.parse(v?.recordedAt),id=v?.actorId,location=v?.locationId,loc=getCityLocation(location);
  const a=accounts.get(id),resident=roster.get(id);
  if(!a||!resident||seen.has(id)||v.type!=="arrive"||v.worldId!==worldId||!Number.isSafeInteger(v.revision)||v.revision<=after||v.revision>maxRev||
     !time(observed)||observed>realMs||realMs-observed>10*60000||!time(v.cityMs)||v.cityMs>cityMs||
     cityMs-v.cityMs>6*3600000||a.lastRealAt!==null&&a.lastRealAt>=realMs||!loc)continue;
  const point=projectWorldLocation({world_state:world},id,new Date(realMs));
  const e="worldlife:"+worldId+":resident-wallet-arrival:"+v.revision+":"+id;
  if(!point||point.locationId!==location||Date.parse(point.observedAt)!==observed||a.journal.some(t=>t.eventKey===e))continue;
  const venue=loc.parent??location, routine=getCityRoutine(resident,new Date(v.cityMs));
  let amount,category,kind;
  const atWork=routine&&(routine.locationId===venue||routine.locationId===location)&&workActivity.test(routine.activity);
  if(atWork&&
     (a.lastIncomeDay===null||a.lastIncomeDay<day(v.cityMs))&&money(a.balance+WAGE)&&money(a.earned+WAGE)){
   amount=WAGE;category="work";kind="income";a.earned+=amount;a.balance+=amount;a.lastIncomeDay=day(v.cityMs);
  }else if(!atWork){
   if(a.journal.some(t=>["purchase","purchase_cart"].includes(t.kind)&&day(t.cityAt)===day(v.cityMs)&&
       (getCityLocation(t.locationId)?.parent??t.locationId)===venue))continue;
   const picks=(venuePurchases[venue]??[]).filter(s=>catalogPurchaseAllowed(s,location,v.cityMs,{adult:true})&&CITY_PRICE_LIST[s]<=a.balance&&money(a.spent+CITY_PRICE_LIST[s]));
   if(!picks.length||!cityEntryAllowed(worldId,location,v.cityMs))continue;
   category=picks[parseInt(txId(worldId,id,e).slice(0,6),16)%picks.length];amount=CITY_PRICE_LIST[category];kind="purchase";
   a.spent+=amount;a.balance-=amount;
  }else continue;
  seen.add(id);a.lastRealAt=realMs;
  a.journal=[...a.journal,{id:txId(worldId,id,e),eventKey:e,kind,category,amount,balanceAfter:a.balance,realAt:realMs,cityAt:v.cityMs,...(kind==="purchase"?{locationId:location}:{})}].slice(-KEEP);
  changed=true;
 }
 return {cursor:maxRev,...(changed?{state:{version:1,worldId,accounts:[...accounts.values()].sort((a,b)=>a.actorId.localeCompare(b.actorId))}}:{})};
}

export function maxCapitalizationDue({world,worldId,cityMs}){
 const config=maxCapitalizationSetting(world,worldId);
 const accounts=world?.living_world_city_economy?.accounts;
 if(!config||!Array.isArray(accounts))return false;
 const a=accounts.find(a=>a?.actorId===config.playerId);
 return !!a&&(a.capitalizationStartedAt===undefined||a.capitalizationStartedAt===config.startCityMs)&&
   dueCapitalizationMonths(config.startCityMs,cityMs)>(a.capitalizedMonths??0);
}

export function advanceMaxCapitalization({world,worldId,playerId,cityMs,realMs}){
 const config=maxCapitalizationSetting(world,worldId);
 if(!config||config.playerId!==playerId||!time(realMs)||world.city_clock?.paused===true||
    world.city_clock?.manualPause===true||!maxCapitalizationDue({world,worldId,cityMs}))return world;
 const previous=world.living_world_city_economy;
 const accounts=readEconomyAccounts(previous,worldId,realMs);
 if(!accounts)return world;
 const a=accounts.find(a=>a.actorId===playerId);
 if(!a)return world;
 const due=dueCapitalizationMonths(config.startCityMs,cityMs), through=a.capitalizedMonths??0;
 // Distinct ledger timestamps in the same commit, always newer than its tail.
 const available=realMs-(a.lastRealAt??-1);
 const count=Math.min(due-through,available,120);
 if(count<1)return world;
 let at=realMs-count+1;
 a.capitalizationStartedAt=config.startCityMs;
 for(let month=through+1;month<=through+count;month++){
  const amount=Math.min(Math.round(a.balance*MAX_MONTHLY_RETURN),LIMIT-a.balance,LIMIT-a.earned);
  if(amount<=0){a.capitalizedMonths=due;break;}
  const e="worldlife:"+worldId+":max-interest:"+playerId+":"+config.startCityMs+":"+month;
  a.earned+=amount;a.balance+=amount;a.lastRealAt=at;a.capitalizedMonths=month;
  a.journal=[...a.journal,{id:txId(worldId,playerId,e),eventKey:e,kind:"interest",category:"monthly_capitalization",
    month,amount,balanceAfter:a.balance,realAt:at++,cityAt:capitalizationAnniversary(config.startCityMs,month)}].slice(-KEEP);
 }
 return {...world,living_world_city_economy:{...previous,accounts}};
}

export function advancePlayerBusinessIncome({world,worldId,playerId,cityMs,realMs,characters=[]}){
 if(!key(worldId)||!key(playerId)||!time(cityMs)||!time(realMs)||world?.living_world_finance_player_id!==playerId)return world;
 const previous=world.living_world_city_economy, rows=readEconomyAccounts(previous,worldId,realMs);
 if(!rows)return world;
 const residents=new Set(characters.filter(adult).map(x=>String(x.id)));
 let paid=false;
 const settled=settleBusinessAccounts({world,worldId,playerId,cityMs,pay:(actorId,due,settlement)=>{
  if(actorId!==playerId&&!residents.has(actorId))return 0;
  let a=rows.find(x=>x.actorId===actorId),fresh=!a;
  if(fresh){if(rows.length>=MAX)return 0;a=init(actorId);}
  const amount=Math.min(due,LIMIT-a.balance,LIMIT-a.earned);
  if(!money(amount)||amount<=0||a.lastRealAt!==null&&realMs<=a.lastRealAt)return 0;
  const e="worldlife:"+worldId+":business-profit:"+actorId+":"+settlement;
  if(a.journal.some(t=>t.eventKey===e))return 0;
  a.earned+=amount;a.balance+=amount;a.lastRealAt=realMs;
  const receipt={id:txId(worldId,actorId,e),eventKey:e,kind:"business_income",category:"business_profit",
   settlement,amount,balanceAfter:a.balance,realAt:realMs,cityAt:cityMs};
  a.journal=[...a.journal,receipt].slice(-KEEP);
  if(fresh)rows.push(a);
  paid=true;return amount;
 }});
 return paid?{...settled,living_world_city_economy:{version:1,worldId,accounts:rows.sort((a,b)=>a.actorId.localeCompare(b.actorId))}}:settled;
}
