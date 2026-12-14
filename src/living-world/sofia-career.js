import {citySofiaId} from "../city-sofia-wardrobe.js";
import {playerOwnedAgency,registerSofiaAgencyIncome,transferPlayerAgency} from "./city-business-ownership.js";
import {cityBusinessListing} from "./business-market-catalog.js";
import {debitPlayerBusiness,readPlayerWallet} from "./city-economy.js";
import {financeRoster} from "./finance-player.js";

const DAY=86400000;
export const sofiaCareerField="city_sofia_career";
const agencyId="model-agency",fundId="sofia-foundation";
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(s);
const validTurn=s=>typeof s==="string"&&/^[1-9]\d{0,19}$/u.test(s);
const money=n=>new Intl.NumberFormat("ru-RU").format(n);
export const careerHomeStory=(story,cast,room)=>story?.title==="Разговор дома — София"&&
  (story.scene?.includes("Они находятся дома одновременно.")||story.scene?.includes("Обычный разговор дома в одной комнате."))&&
  cast?.length===1&&String(cast[0].id)===citySofiaId&&Number(cast[0].age)>=18&&room?.parent==="home";
export const readSofiaCareer=(world,worldId)=>{
  const s=world?.[sofiaCareerField];
  return s?.version===1&&s.worldId===worldId ? s : {version:1,worldId};
};
const put=(world,state)=>({...world,[sofiaCareerField]:state});
const dreams=/(?:о ч[её]м.{0,30}мечта|какая у тебя мечта|какие у тебя мечты|чего ты хочешь от жизни|твоя мечта|мечтаешь|расскажи о своих мечтах|что насч[её]т фонда|расскажи про фонд|как я могу помочь с фондом)/iu;
export const careerDreamQuestion=spoken=>dreams.test(spoken);
export const sofiaAgencyDreamLine="Знаешь, я давно мечтаю о своём модельном агентстве. Хочу сама собирать команду, придумывать съёмки и давать шанс тем, кого обычно не замечают. И когда-нибудь хочу заняться благотворительностью. Вот об этом я часто думаю.";
export function maxAgencyProposal(spoken){
  const text=String(spoken||"").trim().toLocaleLowerCase("ru-RU").replace(/ё/g,"е");
  if(/^[«"“]|(?:^|\s)(?:не|если|вдруг бы)\s/iu.test(text))return false;
  return /^(?:(?:хочешь|слушай|софия|знаешь),\s*|давай[ ,]+|(?:а|ну|так)[ ,]+)*(?:я\s+)?(?:(?:тебе|его|сразу)\s+){0,3}(?:куплю|купим|подарю|(?:могу|готов|хочу)\s+(?:тебе\s+)?купить|купить)(?:\s|[.!?]|$)/iu.test(text)&&
    /агентств|модельн|(?:^|\s)(?:тебе|его|для тебя)(?:\s|[.!?]|$)/iu.test(text);
}
export function careerOfferLine(id,ownedGift=false){
  if(id===agencyId&&ownedGift)return "Макс, правда хочешь передать мне «Линию»? Я была бы рада. Раз агентство уже твоё, покупать его второй раз не нужно.";
  const price=money(cityBusinessListing(id).price);
  return id===agencyId ? "Ты правда хочешь? Мне очень приятно, Макс. Я присматривалась к «Линии», там уже есть команда и студия. Агентство стоит "+price+" кредитов. Вот оно в витрине."
    : "Агентство уже моё. Теперь я хочу сделать то, о чём давно думала: открыть фонд «Открытые двери». Для первых проектов нужно "+price+" кредитов. Поможешь мне его запустить?";
}
export function prepareSofiaCareerDream({world,worldId,storyId,turnId,spoken}){
  if(!uuid(storyId)||!validTurn(turnId))return null;
  const s=readSofiaCareer(world,worldId);
  if(s.pending||s.foundation||s.agency?.storyId===storyId)return null;
  const isDream=careerDreamQuestion(spoken);
  if(isDream&&!s.agency){
    const sameDream=s.dream?.storyId===storyId;
    return {world:sameDream?world:put(world,{...s,dream:{storyId,turnId},offer:null}),line:sofiaAgencyDreamLine};
  }
  if(!s.agency){
    if(s.dream?.storyId!==storyId||!validTurn(s.dream.turnId)||s.dream.turnId===turnId||!maxAgencyProposal(spoken))return null;
    const ownedGift=!!playerOwnedAgency(world,worldId);
    const offer={listingId:agencyId,storyId,turnId,proposedBy:"max",...(ownedGift?{ownedGift:true}:{})};
    return {world:s.offer?.turnId===turnId&&s.offer.storyId===storyId&&s.offer.proposedBy==="max"?world:put(world,{...s,offer}),
      line:careerOfferLine(agencyId,ownedGift),requiresDreamTurn:s.dream.turnId};
  }
  if(!isDream)return null;
  const offer={listingId:fundId,storyId,turnId};
  return {world:s.offer?.turnId===turnId&&s.offer.storyId===storyId?world:put(world,{...s,offer}),line:careerOfferLine(fundId)};
}
export function careerPhoneOffer({world,worldId,storyId}){
  const s=readSofiaCareer(world,worldId);
  if(s.pending?.storyId===storyId)return {paid:true,listingId:s.pending.listingId,storyId,ownedGift:s.pending.ownedGift===true};
  const offer=s.offer;
  if(!offer||offer.storyId!==storyId||!validTurn(offer.turnId)||s.pending)return null;
  const listing=cityBusinessListing(offer.listingId);
  if(!listing || (listing.id===agencyId ? s.agency||!!playerOwnedAgency(world,worldId)!==(offer.ownedGift===true)||offer.proposedBy!=="max" : !s.agency||s.foundation||s.agency.storyId===storyId))return null;
  return {...offer,price:offer.ownedGift?0:listing.price,name:listing.name,details:offer.ownedGift?"Агентство уже принадлежит Максу. Передача без повторной оплаты.":listing.details};
}
export function purchaseCareerListing({world,worldId,storyId,turnId,listingId,roster,realMs,cityMs}){
  const no=reason=>({ok:false,reason,world});
  const s=readSofiaCareer(world,worldId);
  if(s.pending?.storyId===storyId&&s.pending.listingId===listingId&&s.pending.turnId===turnId)
    return {ok:true,world,pending:s.pending};
  const offer=careerPhoneOffer({world,worldId,storyId});
  if(offer?.turnId!==turnId||offer?.listingId!==listingId||offer.paid||
     !roster?.some(c=>String(c.id)===citySofiaId&&Number(c.age)>=18))return no("offer_unavailable");
  const finance=financeRoster(roster,worldId,world.living_world_finance_player_id);
  if(!finance)return no("bank_unavailable");
  if(offer.ownedGift){
    const agency=playerOwnedAgency(world,worldId);
    if(!agency||!Number.isSafeInteger(cityMs)||!Number.isSafeInteger(realMs))return no("offer_unavailable");
    const pending={listingId,storyId,turnId,payerId:finance.playerId,ownerId:citySofiaId,
      receiptId:agency.receiptId,paidAt:realMs,cityAt:cityMs,price:0,ownedGift:true};
    return {ok:true,pending,world:put(world,{...s,pending,offer:null})};
  }
  const ledger=world.living_world_city_economy;
  const wallet=readPlayerWallet({previous:ledger,...finance,worldId,realMs});
  if(!wallet)return no("bank_unavailable");
  const debit=debitPlayerBusiness({previous:ledger,...finance,worldId,realMs,cityMs,
    sequence:wallet.nextSequence,listingId,recipientId:citySofiaId});
  if(!debit.ok)return no(debit.reason);
  const pending={listingId,storyId,turnId,payerId:finance.playerId,ownerId:citySofiaId,
    receiptId:debit.receipt.id,paidAt:realMs,cityAt:cityMs,price:debit.receipt.amount};
  return {ok:true,pending,world:put({...world,living_world_city_economy:debit.state,
     living_world_finance_player_id:finance.playerId},{...s,pending,offer:null})};
}
export function finalizeSofiaCareer({world,worldId,storyId,cityMs,realMs}){
  const s=readSofiaCareer(world,worldId),p=s.pending;
  if(!p||p.storyId!==storyId||p.ownerId!==citySofiaId||![agencyId,fundId].includes(p.listingId)||
     !Number.isSafeInteger(cityMs)||!Number.isSafeInteger(realMs))return world;
  if(p.listingId===agencyId&&s.agency||p.listingId===fundId&&(!s.agency||s.agency.storyId===storyId||s.foundation))return world;
  const ownership={...p,openedAt:Math.max(p.cityAt,cityMs),finishedAt:realMs};
  const transferred=p.ownedGift?transferPlayerAgency(world,worldId,cityMs,p.receiptId,p.ownerId):world;
  if(!transferred)return world;
  const closed=put(transferred,{...s,pending:null,...(p.listingId===agencyId?{agency:ownership}:
    {foundation:{...ownership,budget:p.price,nextAt:ownership.openedAt+2*DAY,grants:[]}})});
  return p.listingId===agencyId?registerSofiaAgencyIncome(closed,worldId,ownership):closed;
}
export function grantPhoneAgencyToSofia({world,worldId,recipientId,playerId,cityMs,realMs}){
 const s=readSofiaCareer(world,worldId),e=world?.city_owned_businesses?.entries?.[agencyId];
 if(recipientId!==citySofiaId||s.agency||s.pending||e?.recipientId!==citySofiaId)return world;
 return put(world,{...s,offer:null,agency:{listingId:agencyId,ownerId:citySofiaId,payerId:playerId,receiptId:e.receiptId,
  openedAt:cityMs,finishedAt:realMs,cityAt:cityMs,paidAt:realMs,price:0,ownedGift:true}});
}
const projects=[
  ["Кружки после школы","Фонд оплатил материалы и оборудование для бесплатных занятий в школьных кружках.",420_000],
  ["Оборудование для поликлиники","Фонд профинансировал закупку оборудования для городской поликлиники.",670_000],
  ["Спорт без барьеров","Фонд оплатил инвентарь и бесплатные места в секциях городской спортшколы.",520_000],
  ["Доступ в библиотеку","Фонд профинансировал адаптированные книги и программы городской библиотеки.",390_000],
  ["Помощь семьям","Фонд выделил средства городской социальной службе на адресную помощь.",500_000],
];
export function foundationWorkDue({world,worldId,cityMs}){
  const f=readSofiaCareer(world,worldId).foundation;
  return f?.ownerId===citySofiaId&&Number.isSafeInteger(f.nextAt)&&f.nextAt<=cityMs&&
    Number.isSafeInteger(f.budget)&&f.budget>0&&Array.isArray(f.grants)&&f.grants.length<projects.length*2;
}
export function advanceSofiaFoundation(args){
  const {world,worldId,cityMs}=args;
  if(!foundationWorkDue(args))return world;
  const s=readSofiaCareer(world,worldId),f=s.foundation;
  const grants=[...f.grants];
  let budget=f.budget,nextAt=f.nextAt;
  // Catch up after a skip using the original due dates, never more than the starting fund.
  while(nextAt<=cityMs&&budget>0&&grants.length<projects.length*2){
    const index=grants.length, [title,text,amount]=projects[index%projects.length];
    if(budget<amount)break;
    grants.push({index,at:nextAt,title,text,amount});budget-=amount;nextAt+=7*DAY;
  }
  return grants.length===f.grants.length?world:put(world,{...s,foundation:{...f,grants,budget,nextAt}});
}
export function readSofiaCareerNews({world,worldId,cityMs}){
  const s=readSofiaCareer(world,worldId),f=s.foundation,posts=[];
  if(s.agency?.openedAt<=cityMs)posts.push({key:"sofia-agency-open",at:s.agency.openedAt,
    title:"София возглавила модельное агентство «Линия»",text:"У готового агентства в деловом квартале новая владелица. Офис и студия продолжают работу."});
  if(f?.openedAt<=cityMs){
    posts.push({key:"sofia-foundation-open",at:f.openedAt,title:"София открыла фонд «Открытые двери»",
      text:"Фонд начал работу с собственного бюджета на городские проекты."});
    for(const grant of (f.grants||[]).slice(-10))if(grant.at<=cityMs)posts.push({key:"sofia-foundation-"+grant.index,at:grant.at,
      title:"«Открытые двери»: "+grant.title,text:grant.text+" Сумма: "+money(grant.amount)+" кредитов."});
  }
  return posts;
}
export function sofiaCareerProfession(state,person){
  if(String(person.id)!==citySofiaId||state?.agency?.ownerId!==citySofiaId)return person;
  return {...person,sofiaOwnsAgency:true,profession:state.foundation?.ownerId===citySofiaId?
    "Владелица модельного агентства и основательница благотворительного фонда":"Владелица модельного агентства «Линия»"};
}
