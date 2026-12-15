import {applyNovolendEpisode,readNovolendSeason} from "./novolend-season.js";
import {applyBusinessStory,businessStoryActions,readBusinessStories} from "./novolend-business-stories.js";
import {cityLeraPortraitPath} from "../city-civic-art.js";
import {applyBankBetrayalCase,bankCaseActions,readBankBetrayalCase} from "./bank-betrayal-case.js";
import {applyGranovBusinessOffer,readGranovBusinessOffer} from "./granov-patron.js";
import {bankPurchaseStoryBlock,bankStoryVisibility,publishBankPublicResponse} from "./bank-story-rollout.js";
import {attachBankRecovery,cityBankRecoveryCapital,readBankRecovery} from "./bank-recovery.js";
import {cityBusinessListing} from "./business-market-catalog.js";
import {creditMunicipalBankSale,readMunicipalBankBudget} from "./municipal-bank-sale.js";
import {isSharedHomeLocation} from "../city-navigation.js";
import {applyOwnedStaffDecision,initializeBusinessStaff,readBusinessTeam,readStaffHistory} from "./city-business-staff.js";
import {rememberSofiaBusinessRole} from "./sofia-career-memory.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {grantPhoneAgencyToSofia} from "./sofia-career.js";
import {activateMaxBusinessCenter,businessAvailability,businessRecipient,readCityBusinesses,registerBusinessPurchase,transferBusiness} from "./city-business-ownership.js";
import {createHash} from "node:crypto";
import {appendCityMoneyReceipt,findCityMoneyRequest,closeCityMoneyRequest,readCityMoneyRequests} from "./city-chat-money.js";
import {appendCityText} from "../city-text-inbox.js";
import {advanceProjectFunding,readCivicInstitutions,readProjectFunding,resolveProjectFunding,readMaxSponsorStatus,readSponsorshipSignals} from "./project-funding.js";
// Unified, authenticated game-phone domain adapter. Pure reducers; caller
// owns world locks, compare-and-set persistence and trusted city position.
import {canRespondLiveToItem,conversationGiftEvidence,projectLiveGiftReactions,validGiftConversation} from "./live-gift.js";
import {financeRoster} from "./finance-player.js";
import {enableMaxImba,readPlayerWallet,applyPlayerTransfer,quoteCityCart,debitPlayerBusiness,debitPlayerBankRecovery} from "./city-economy.js";
import {applyPlayerCommerceCart,applyCommerceAction,readOwnerCommerce} from "./city-inventory.js";
import {readFamilyRequests,resolveFamilyRequest} from "./family-requests.js";
import {readFamilyBank,configureFamilyBank} from "./family-bank.js";
import {promiseFamilyPayment,advanceFinancialMemory} from "./financial-psychology.js";
import {readTransportInbox,applyTransportAction,transportPositions} from "./shared-transport.js";
import {transportRoute} from "./transport-route.js";
import {readResidenceView,applyResidenceAction} from "./private-residences.js";
import {CITY_CATALOG,ONLINE_STORES,catalogPurchaseAllowed,cityInstantGiftStore} from "./city-catalog.js";
import {cityEntryAllowed} from "./city-conditions.js";
import {applyCarGift} from "./property-assets.js";
import {handCarKeysInStory,isCarInUse,residentAtGiftLocation,residentAtHomeKeyHandoff} from "./car-gift-flow.js";
import {projectVacationForOwner,residentIsVacationing} from "./vacation-flow.js";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0;
const fields=Object.freeze({
 chat_transfer:["recipientId","amount","requestId"], chat_gift:["recipientId","sku","amount","requestId"], chat_decline:["recipientId","requestId"],
 bank_betrayal_case:["kind"], business_story:["kind","amount"], city_episode:["episodeId","choice"], granov_bank_offer:["kind"], buy_business:["listingId","price"], bank_investment:["amount","saleReceiptId"], bank_public_statement:["kind"], business_staff:["listingId","kind","recipientId"], business_role:["listingId","kind","recipientId"],
 imba:[], transfer:["recipientId","amount"], buy:["storeId","lines","assetId"], pay_request:["requestId","decision"], fund_project:["requestId","decision","amount"], promise:["requestId"],
 family_card:["enabled","dailyLimit","monthlyAllowance","expectedBankRevision"],
 item:["kind","itemId","orderId","giftId","recipientId","quantity","conversationType","conversationId"],
 car_gift:["kind","assetId","giftId","recipientId","conversationType","conversationId"],
 ride:["kind","assetId","passengerId","fromId","toId","maxFare","rideId"],
 residence:["kind","propertyId","guestId","grantId"]
});
export const isBusinessCommerceAction=action=>["buy_business","business_role","business_staff","bank_investment","bank_public_statement"].includes(action);
const storyIdValid=id=>typeof id==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(id);
const noExtra=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
export function parseCommercePhoneAction(body){
 if(!noExtra(body,["action","revision","payload","storyId"])||!Object.hasOwn(fields,body.action)||!integer(body.revision)||
    !noExtra(body.payload,fields[body.action])||body.storyId!==undefined&&(!isBusinessCommerceAction(body.action)||!storyIdValid(body.storyId)))return null;
 const p=body.payload;
 switch(body.action){
 case "chat_transfer":
 case "chat_gift":
 case "chat_decline":
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(p.recipientId||"")||
     (p.requestId!==undefined&&!hex(p.requestId))||
     (body.action==="chat_decline"?!hex(p.requestId):!integer(p.amount)||p.amount<1)||
     (body.action==="chat_gift"&&!cityInstantGiftStore(p.sku)))return null;break;
 case "imba":break;
 case "business_staff":
  if(!key(p.listingId)||!["hire","fire"].includes(p.kind)||!key(p.recipientId))return null;break;
 case "business_role":
  if(!key(p.listingId)||!["gift","assign","remove"].includes(p.kind)||
     (p.kind==="remove"?p.recipientId!==undefined:!key(p.recipientId)))return null;break;
 case "city_episode":if(!key(p.episodeId)||!["a","b"].includes(p.choice))return null;break;
 case "business_story":if(!businessStoryActions.includes(p.kind)||(p.kind.startsWith("debt_")?!integer(p.amount)||p.amount<1:p.amount!==undefined))return null;break;
 case "bank_betrayal_case":if(!bankCaseActions.includes(p.kind))return null;break;
 case "granov_bank_offer":if(!["meet","decline","documents"].includes(p.kind))return null;break;
 case "bank_public_statement":if(!["pending","purchased"].includes(p.kind))return null;break;
 case "bank_investment":if(!hex(p.saleReceiptId)||p.amount!==cityBankRecoveryCapital)return null;break;
 case "buy_business":if(!key(p.listingId)||!integer(p.price)||p.price<1)return null;break;
 case "transfer":if(!key(p.recipientId)||!integer(p.amount)||p.amount<1)return null;break;
 case "buy":if(!key(p.storeId)||!Array.isArray(p.lines)||p.lines.length<1||p.lines.length>12||!p.lines.every(x=>noExtra(x,["sku","quantity"])&&key(x.sku)&&Number.isInteger(x.quantity)&&x.quantity>=1&&x.quantity<=5)||p.assetId!==undefined&&!hex(p.assetId))return null;break;
 case "pay_request":if(!hex(p.requestId)||!["pay","decline"].includes(p.decision))return null;break;
 case "fund_project":if(!hex(p.requestId)||!["fund","decline","partial"].includes(p.decision)||
   (p.decision==="partial"?(!integer(p.amount)||p.amount<1):p.amount!==undefined))return null;break;
 case "promise":if(!hex(p.requestId))return null;break;
 case "family_card":if(typeof p.enabled!=="boolean"||![p.dailyLimit,p.monthlyAllowance,p.expectedBankRevision].every(integer))return null;break;
 case "item":
  if(!["receive","offer_gift","accept_gift","decline_gift","wear","remove","consume"].includes(p.kind))return null;
  if(p.kind==="receive"?!hex(p.orderId):["accept_gift","decline_gift"].includes(p.kind)?!hex(p.giftId):!hex(p.itemId))return null;
  if((p.conversationType!==undefined||p.conversationId!==undefined)&&
    (p.kind!=="offer_gift"||!validGiftConversation(p.conversationType,p.conversationId)))return null;
  if(p.kind==="offer_gift"&&!key(p.recipientId)||p.kind==="consume"&&(!Number.isInteger(p.quantity)||p.quantity<1||p.quantity>5))return null;
  break;
 case "car_gift":
  if((p.conversationType!==undefined||p.conversationId!==undefined)&&
     (p.kind!=="offer"||p.conversationType!=="story"||!validGiftConversation(p.conversationType,p.conversationId)))return null;
  if(!["offer","cancel"].includes(p.kind)|| (p.kind==="offer"
    ? !hex(p.assetId)||!key(p.recipientId)||p.giftId!==undefined
    : !hex(p.giftId)||p.assetId!==undefined||p.recipientId!==undefined))return null;
  break;
 case "ride":
  if(!["offer_car","book_taxi","accept","decline","cancel"].includes(p.kind))return null;
  if(["offer_car","book_taxi"].includes(p.kind)&&(!key(p.fromId)||!key(p.toId)))return null;
  if(p.kind==="offer_car"&&(!hex(p.assetId)||!key(p.passengerId))||p.kind==="book_taxi"&&!integer(p.maxFare)||["accept","decline","cancel"].includes(p.kind)&&!hex(p.rideId))return null;
  break;
 case "residence":
  if(!["invite","offer_key","accept","decline","revoke"].includes(p.kind))return null;
  if(["invite","offer_key"].includes(p.kind)?!hex(p.propertyId)||!key(p.guestId):!hex(p.grantId))return null;
  break;
 }
 return structuredClone(body);
}
function scope({world,worldId,characters,cityMs,realMs}){
 if(!world||typeof world!=="object"||Array.isArray(world)||!key(worldId)||!time(cityMs)||!time(realMs))return null;
 const roster=financeRoster(characters,worldId,world.living_world_finance_player_id);
 const revision=world.living_world_phone_revision??0;
 if(!roster||!integer(revision)||revision>=Number.MAX_SAFE_INTEGER)return null;
 return {...roster,revision,worldId,cityMs,realMs};
}
export function readCommercePhone({world,worldId,characters,cityMs,realMs,confirmedLocationId,conditionsEnabled=false}={}){
 const s=scope({world,worldId,characters,cityMs,realMs});
 if(!s)return null;
 const common={...s,actorId:s.playerId};
 const wallet=readPlayerWallet({...s,previous:world.living_world_city_economy});
 const inventory=readOwnerCommerce({...common,previous:world.living_world_city_inventory});
 const portfolio=activateMaxBusinessCenter({...s,world});
 const residence=readResidenceView({...common,previous:world.living_world_private_residences,commerce:world.living_world_city_inventory});
 if(!wallet||!inventory||!residence)return null;
 const caseView=readBankBetrayalCase({...s,world,confirmedLocationId});
 if(caseView?.support)caseView.support.portrait=cityLeraPortraitPath;
 return {revision:s.revision,currency:"city_credits",playerId:s.playerId,locationId:confirmedLocationId??null,wallet,inventory,residence,
  family:readFamilyBank({...common,previous:world.living_world_family_bank}),
  businesses:readCityBusinesses({...s,world:portfolio}).map(item=>{
   if(!item.owned&&item.id==="bank"){
    const step=bankStoryVisibility({world,worldId,cityMs});
    const block=bankPurchaseStoryBlock({world,worldId,cityMs});
    return {...item,available:item.available&&!block,storyBlock:block,details:!step.listed?"Город пока не объявил продажу.":!step.revealed?"Город объявил продажу, но не раскрыл подробности.":item.details};
   }
   if(!item.owned)return item;
   const team=readBusinessTeam({world:portfolio,worldId,listingId:item.id,roster:s.characters,cityMs});
   return {...item,team,owned:{...item.owned,managerId:team?.managerId??null}};
  }),
  sofiaStaffActivity:readStaffHistory({world,worldId,actorId:citySofiaId,cityMs}).slice(-5),
  municipalBudget:readMunicipalBankBudget({world,worldId,cityMs}),
  bankBetrayalCase:caseView,
  businessStories:readBusinessStories({...s,world}),
  citySeason:readNovolendSeason({...s,world}),
  bankInvitation:readGranovBusinessOffer({world,worldId,cityMs}),
  businessPeople:s.characters.filter(c=>businessRecipient(c,s.playerId)).map(c=>({id:String(c.id),name:String(c.name).slice(0,80)})),
  civicInstitutions:readCivicInstitutions({world,worldId,cityMs}),
  projectFunding:readProjectFunding({world,worldId,cityMs}).map(request=>({...request,
    loyalty:readSponsorshipSignals({world,worldId,actorId:request.requesterId,cityMs}).loyalty})),
  sponsorship:{...readMaxSponsorStatus({world,worldId,cityMs}),...readSponsorshipSignals({world,worldId,cityMs})},
  personalRequests:readCityMoneyRequests({world,worldId,roster:s.characters,cityMs}),
  requests:readFamilyRequests({...common,previous:world.living_world_family_requests}),
  vacations:projectVacationForOwner({...s,world}),
  rides:readTransportInbox({...common,previous:world.living_world_shared_transport}),
  contacts:s.characters.filter(c=>String(c.id)!==s.playerId&&/^\d{1,3}$/.test(String(c.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120).map(c=>({id:String(c.id),name:String(c.name??"").slice(0,80),canReceiveKeys:residentAtGiftLocation(world,c,confirmedLocationId,realMs),canHandKeysAtHome:residentAtHomeKeyHandoff(world,c,confirmedLocationId,realMs)})),
  instantGifts:Object.values(CITY_CATALOG).filter(c=>cityInstantGiftStore(c.id)).map(c=>({id:c.id,name:c.name,price:c.price,kind:c.kind})),
  catalog:Object.values(CITY_CATALOG).map(c=>({id:c.id,name:c.name,price:c.price,locations:c.locations,kind:c.kind,
    availableAt:c.locations.filter(location=>catalogPurchaseAllowed(c.id,location,cityMs,{adult:true})&&
      (ONLINE_STORES.includes(location)||location===confirmedLocationId&&(!conditionsEnabled||cityEntryAllowed(worldId,location,cityMs))))})),onlineStores:ONLINE_STORES,
  taxiQuotes:confirmedLocationId?["residential","center","park","waterfront","cafe","restaurant","mall","office","resparking","centerparking","mallparking"].map(toId=>({toId,quote:transportRoute({worldId,fromId:confirmedLocationId,toId,cityMs,conditionsEnabled})})).filter(x=>x.quote):[]
 };
}
export function applyCommercePhoneAction({world,worldId,characters,cityMs,realMs,confirmedLocationId,request,conditionsEnabled=false,unavailableIds=[],liveGift=null}={}){
 const unchanged=world,fail=reason=>({ok:false,reason,world:unchanged});
 const s=scope({world,worldId,characters,cityMs,realMs}),a=parseCommercePhoneAction(request);
 if(!s||!a||!Array.isArray(unavailableIds))return fail("invalid_request");
 if(a.revision!==s.revision)return fail("stale_revision");
 if(isBusinessCommerceAction(a.action)&&!isSharedHomeLocation(confirmedLocationId))return fail("business_home_only");
 if(isBusinessCommerceAction(a.action)&&a.payload.listingId==="business-center")world=activateMaxBusinessCenter({...s,world});
 if(a.action==="city_episode"){
  const result=applyNovolendEpisode({...s,world},a.payload);
  return result?{ok:true,world:{...result,living_world_phone_revision:s.revision+1},revision:s.revision+1}:fail("story_choice_unavailable");
 }
 if(a.action==="bank_betrayal_case"){
  const result=applyBankBetrayalCase({...s,world,confirmedLocationId},a.payload.kind);
  return result?{ok:true,world:{...result,living_world_phone_revision:s.revision+1},revision:s.revision+1}:fail("bank_case_unavailable");
 }
 const p=a.payload,actorId=s.playerId,source="worldlife:"+worldId+":phone:"+(s.revision+1);
 const economy=world.living_world_city_economy,commerce=world.living_world_city_inventory,requests=world.living_world_family_requests;
 const wallet=readPlayerWallet({...s,previous:economy});
 if(!wallet)return fail("invalid_ledger");
 if(a.action==="business_story"){
  const r=applyBusinessStory({...s,world,wallet},p);
  return r.ok?{ok:true,world:{...r.world,living_world_phone_revision:s.revision+1},revision:s.revision+1}:fail(r.reason);
 }
 const common={...s,actorId,sequence:wallet.nextSequence,conditionsEnabled,source};
 let next={...world},r,reactionGiftId;
 switch(a.action){
 case "chat_transfer":
 case "chat_gift":
 case "chat_decline":{
  if(!s.characters.some(c=>String(c.id)===p.recipientId&&c.id!==s.playerId&&/^\d{1,3}$/u.test(String(c.age))&&c.age>=18&&c.age<=120))return fail("participant_unavailable");
  const pending=p.requestId?findCityMoneyRequest({world,worldId,actorId:p.recipientId,id:p.requestId,cityMs}):null;
  if(p.requestId&&!pending)return fail("request_unavailable");
  if(a.action==="chat_decline"){
   next=closeCityMoneyRequest({world:next,worldId,request:pending,cityMs});
   if(!next)return fail("request_unavailable");
   const noted=appendCityText({world:next,worldId,roster:s.characters,senderId:"max",recipientId:p.recipientId,cityMs,eventKey:"money-decline:"+pending.id,text:"Не в этот раз."});
   const response=appendCityText({world:noted,worldId,roster:s.characters,senderId:p.recipientId,recipientId:"max",cityMs,eventKey:"money-decline-reply:"+pending.id,text:"Хорошо, Макс. Спасибо, что ответил."});
   if(noted===next||response===noted)return fail("participant_unavailable");
   next=response;r={ok:true};break;
  }
  if(pending&&(pending.amount!==p.amount||pending.kind!==(a.action==="chat_gift"?"gift":"cash")||pending.sku!==p.sku))return fail("price_or_availability_changed");
  if(a.action==="chat_gift"){
   const storeId=cityInstantGiftStore(p.sku);
   if(!storeId||p.amount!==CITY_CATALOG[p.sku]?.price)return fail("price_or_availability_changed");
   const requestId=pending?.id??createHash("sha256").update(source).digest("hex").slice(0,32);
   r=applyPlayerCommerceCart({...common,previous:economy,commerce,storeId,lines:[{sku:p.sku,quantity:1}],
     beneficiaryId:p.recipientId,requestId,instantGift:true});
   if(r.ok)next.living_world_city_inventory=r.commerce;
  }else r=applyPlayerTransfer({...common,previous:economy,recipientId:p.recipientId,amount:p.amount});
  if(!r.ok)break;
  next.living_world_city_economy=r.state;
  if(pending){
   next=closeCityMoneyRequest({world:next,worldId,request:pending,cityMs,receiptId:r.receipt.id});
   if(!next)return fail("request_unavailable");
  }
  const noted=appendCityMoneyReceipt({world:next,worldId,roster:s.characters,recipientId:p.recipientId,cityMs,receipt:r.receipt,sku:p.sku});
  if(!noted)return fail("participant_unavailable");
  next=noted;break;
 }
 case "imba":r=enableMaxImba({...common,previous:economy});if(r.ok)next.living_world_city_economy=r.state;break;
 case "transfer":r=applyPlayerTransfer({...common,previous:economy,recipientId:p.recipientId,amount:p.amount});if(r.ok)next.living_world_city_economy=r.state;break;
 case "business_staff":{
  const result=applyOwnedStaffDecision({world,worldId,listingId:p.listingId,ownerId:actorId,roster:s.characters,cityMs,
   kind:p.kind,workerId:p.recipientId});
  if(!result)return fail("business_unavailable");
  next=p.kind==="fire"&&p.recipientId===citySofiaId?
   rememberSofiaBusinessRole({world:result.world,worldId,listingId:p.listingId,cityMs,revision:s.revision+1,kind:"end"}):result.world;
  r={ok:true};break;
 }
 case "business_role":{
  const listed=cityBusinessListing(p.listingId);
  if(!listed)return fail("business_unavailable");
  if(p.kind!=="remove"&&!s.characters.some(c=>String(c.id)===p.recipientId&&businessRecipient(c,actorId)))
   return fail("participant_unavailable");
  const scope={world,worldId,playerId:actorId,listingId:p.listingId,recipientId:p.recipientId??null,cityMs};
  const moved=p.kind==="gift"?transferBusiness(scope):applyOwnedStaffDecision({world,worldId,listingId:p.listingId,
   ownerId:actorId,roster:s.characters,cityMs,kind:p.kind,workerId:p.recipientId})?.world;
  if(!moved)return fail("business_unavailable");
  next=p.kind==="gift"&&p.listingId==="model-agency"?grantPhoneAgencyToSofia({...scope,world:moved,realMs}):moved;
  const oldManager=readBusinessTeam({world,worldId,listingId:p.listingId,roster:s.characters,cityMs})?.managerId;
  if(p.recipientId===citySofiaId||oldManager===citySofiaId)
   next=rememberSofiaBusinessRole({world:next,worldId,listingId:p.listingId,cityMs,revision:s.revision+1,
    kind:p.recipientId===citySofiaId?p.kind:"end"});
  if(p.kind==="gift"&&p.recipientId){
   const text="Передаю тебе в собственность: "+listed.name+". Будущая прибыль теперь твоя.";
   next=appendCityText({world:next,worldId,roster:s.characters,senderId:"max",recipientId:p.recipientId,
    cityMs,eventKey:"business-role:"+String(s.revision+1),text});
  }
  r={ok:true};break;
 }
 case "granov_bank_offer":{
  if(confirmedLocationId!=="businesscenteroffice")return fail("bank_offer_office_only");
  const recorded=applyGranovBusinessOffer({world,worldId,cityMs,locationId:confirmedLocationId,kind:p.kind});
  if(!recorded)return fail("business_unavailable");
  next=recorded;r={ok:true};break;
 }
 case "bank_public_statement":{
  const published=publishBankPublicResponse({world,worldId,cityMs,kind:p.kind});
  if(!published)return fail("price_or_availability_changed");
  next=published;r={ok:true};break;
 }
 case "bank_investment":{
  const recovery=readBankRecovery({world,worldId,cityMs});
  if(!recovery?.canInvest)return fail("business_unavailable");
  if(recovery.saleReceiptId!==p.saleReceiptId||p.amount!==recovery.required)return fail("price_or_availability_changed");
  r=debitPlayerBankRecovery({...common,previous:economy,saleReceiptId:p.saleReceiptId});
  if(!r.ok)break;
  const recorded=attachBankRecovery({world:{...next,living_world_city_economy:r.state},worldId,playerId:actorId,cityMs,receipt:r.receipt});
  if(!recorded)return fail("business_unavailable");
  next=recorded;break;
 }
 case "buy_business":{
  const storyBlock=p.listingId==="bank"?bankPurchaseStoryBlock({world,worldId,cityMs}):null;
  if(storyBlock)return fail(storyBlock);
  const unavailable=businessAvailability(world,worldId,actorId,p.listingId);
  if(unavailable)return fail(unavailable);
  if(p.price!==cityBusinessListing(p.listingId).price)return fail("price_or_availability_changed");
  r=debitPlayerBusiness({...common,previous:economy,listingId:p.listingId,recipientId:actorId});
  if(!r.ok)break;
  const purchased=registerBusinessPurchase({world:next,worldId,playerId:actorId,listingId:p.listingId,cityMs,receiptId:r.receipt.id});
  if(!purchased)return fail("business_unavailable");
  next=initializeBusinessStaff({world:{...purchased,living_world_city_economy:r.state},worldId,
   listingId:p.listingId,roster:s.characters,cityMs});
  if(p.listingId==="bank"){
   const credited=creditMunicipalBankSale({world:next,before:world,worldId,roster:s.characters,playerId:actorId,cityMs,receipt:r.receipt});
   if(!credited)return fail("business_unavailable");
   next=credited;
  }
  break;
 }
 case "buy":
  if(!quoteCityCart({lines:p.lines,storeId:p.storeId,cityMs}))return fail("invalid_cart");
  r=applyPlayerCommerceCart({...common,previous:economy,commerce,storeId:p.storeId,lines:p.lines,assetId:p.assetId,confirmedLocationId});
  if(r.ok){next.living_world_city_economy=r.state;next.living_world_city_inventory=r.commerce;}break;
 case "pay_request":
  r=resolveFamilyRequest({...common,requests,previous:economy,commerce,world,requestId:p.requestId,decision:p.decision});
  if(r.ok){next.living_world_city_economy=r.state;next.living_world_city_inventory=r.commerce;next.living_world_family_requests=r.requests;}break;
 case "fund_project":
  r=resolveProjectFunding({...common,world,requestId:p.requestId,decision:p.decision,amount:p.amount});
  if(r.ok){next.living_world_city_economy=r.world.living_world_city_economy;next.living_world_project_funding=r.world.living_world_project_funding;}
  break;
 case "promise":r=promiseFamilyPayment({...common,previous:world.living_world_financial_promises,requests,requestId:p.requestId});if(r.ok)next.living_world_financial_promises=r.state;break;
 case "family_card":
  r=configureFamilyBank({...common,previous:world.living_world_family_bank,expectedRevision:p.expectedBankRevision,enabled:p.enabled,dailyLimit:p.dailyLimit,monthlyAllowance:p.monthlyAllowance});
  if(r.ok)next.living_world_family_bank=r.state;break;
 case "item":
  if(p.recipientId&&(unavailableIds.includes(p.recipientId)||residentIsVacationing(world,p.recipientId)))return fail("participant_unavailable");
  if(p.conversationId){
   if(!liveGift||liveGift.type!==p.conversationType||liveGift.id!==p.conversationId||liveGift.recipientId!==p.recipientId)return fail("gift_conversation_changed");
   const item=commerce?.items?.find(i=>i.id===p.itemId&&i.ownerId===actorId);
   if(!item||!canRespondLiveToItem(item.sku))return fail("gift_unavailable");
   const prior=commerce.gifts?.find(g=>g.itemId===item.id&&g.fromId===actorId&&g.toId===p.recipientId&&g.status==="pending");
   // A new offer and its acceptance are committed together; preserve the
   // ledger's strictly increasing offer/resolution timestamps.
   const offered=prior?{ok:true,state:commerce}:applyCommerceAction({...common,realMs:realMs-1,previous:commerce,operationSource:source,
    action:{kind:"offer_gift",item_id:p.itemId,recipient_id:p.recipientId}});
   if(!offered.ok)return fail(offered.reason);
   const gift=prior||offered.state.gifts.at(-1);
   reactionGiftId=gift.id;
   r=applyCommerceAction({...common,actorId:p.recipientId,previous:offered.state,operationSource:conversationGiftEvidence(worldId,liveGift,gift.id),
    action:{kind:"accept_gift",gift_id:gift.id}});
  }else r=applyCommerceAction({...common,previous:commerce,operationSource:source,action:{kind:p.kind,item_id:p.itemId,order_id:p.orderId,gift_id:p.giftId,recipient_id:p.recipientId,quantity:p.quantity}});
  if(r.ok)next.living_world_city_inventory=r.state;break;
 case "car_gift":{
  const recipient=s.characters.find(c=>String(c.id)===p.recipientId);
  if(p.conversationId){
   if(!liveGift||liveGift.type!=="story"||liveGift.id!==p.conversationId||liveGift.recipientId!==p.recipientId||liveGift.homeKeyHandoff!==true)
    return fail("gift_conversation_changed");
   if(!recipient||unavailableIds.includes(p.recipientId))return fail("gift_recipient_not_here");
   r=handCarKeysInStory(commerce,{world,worldId,actorId,recipient,assetId:p.assetId,cityMs,realMs,confirmedLocationId,conversation:liveGift});
   if(r.ok){next.living_world_city_inventory=r.state;reactionGiftId=r.giftId;}
   break;
  }
  if(p.kind==="offer"&&(!recipient||unavailableIds.includes(p.recipientId)||!residentAtGiftLocation(world,recipient,confirmedLocationId,realMs)))return fail("gift_recipient_not_here");
  r=applyCarGift(commerce,{...common,actorId,action:p.kind,assetId:p.assetId,giftId:p.giftId,recipientId:p.recipientId,confirmedLocationId,inTransit:p.kind==="offer"&&isCarInUse(world,p.assetId,cityMs)});
  if(r.ok)next.living_world_city_inventory=r.state;
  break;
 }
 case "ride":{
  if(p.passengerId&&unavailableIds.includes(p.passengerId))return fail("participant_unavailable");
  const positions=transportPositions(world,s.characters,realMs);
  // Only the server-resolved player navigation location may establish origin.
  if(confirmedLocationId)positions[actorId]={locationId:confirmedLocationId,realAt:realMs};
  r=applyTransportAction({...common,previous:world.living_world_shared_transport,commerce,positions,action:{kind:p.kind,asset_id:p.assetId,passenger_id:p.passengerId,from_id:p.fromId,to_id:p.toId,max_fare:p.maxFare,ride_id:p.rideId}});
  if(r.ok)next.living_world_shared_transport=r.state;break;
 }
 case "residence":
  if(p.guestId&&unavailableIds.includes(p.guestId))return fail("participant_unavailable");
  r=applyResidenceAction({...common,previous:world.living_world_private_residences,commerce,action:{kind:p.kind,property_id:p.propertyId,guest_id:p.guestId,grant_id:p.grantId}});
  if(r.ok){next.living_world_private_residences=r.state;next.living_world_city_inventory=r.commerce;}break;
 }
 if(!r?.ok)return fail(r?.reason??"action_unavailable");
 next.living_world_finance_player_id=s.playerId;
 next.living_world_phone_revision=s.revision+1;
 if(a.action==="imba"){
   const funded=advanceProjectFunding({...s,world:next});
   if(funded!==next)Object.assign(next,funded);
 }
 next.living_world_financial_memory=advanceFinancialMemory({...common,previous:world.living_world_financial_memory,economy:next.living_world_city_economy,commerce:next.living_world_city_inventory,requests:next.living_world_family_requests,promises:next.living_world_financial_promises});
 const reaction=p.conversationId?projectLiveGiftReactions(next,worldId,p.conversationType,p.conversationId,p.recipientId).find(g=>g.id===reactionGiftId):null;
 if(p.conversationId&&!reaction)return fail("gift_unavailable");
 return {ok:true,world:next,revision:next.living_world_phone_revision,...(reaction?{giftReaction:reaction}:{})};
}
