import {createHash} from "node:crypto";
import {getCityLocation} from "../city-navigation.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {appendCityText} from "../city-text-inbox.js";
import {CITY_CATALOG,cityInstantGiftStore} from "./city-catalog.js";
import {readEconomyAccounts} from "./city-economy.js";
import {recordPurchaseDelta} from "./city-inventory.js";
import {financeRoster} from "./finance-player.js";

const DAY=86400000;
const idPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const token=/^[a-f0-9]{32}$/u;
const stamp=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);
const residents=roster=>Array.isArray(roster)?roster.filter(p=>idPattern.test(p?.id)&&!/^(?:макс|max)$/iu.test(String(p.name).trim())&&/^\d{1,3}$/u.test(String(p.age))&&p.age>=18&&p.age<=120):[];
const credits=n=>new Intl.NumberFormat("ru-RU").format(n)+" ₵";
const offers={
 mall:[["gift","cosmetics"],["gift","gift_perfume_set"],["gift","gift_silk_scarf"],["gift","gift_headphones"],["gift","weekend_bag"]],
 gym:[["cash",900,"на занятие с тренером"],["cash",3000,"на абонемент в зал"]],
 restaurant:[["cash",850,"на ужин"],["cash",1750,"на ужин на двоих"]],
 cafe:[["cash",690,"на бранч"]],
};
function rows(world,worldId){
 const l=world?.living_world_chat_money_requests;
 if(l==null)return [];
 if(l.version!==1||l.worldId!==worldId||!Array.isArray(l.items)||l.items.length>80||new Set(l.items.map(x=>x?.id)).size!==l.items.length)return null;
 if(!l.items.every(r=>r&&token.test(r.id)&&idPattern.test(r.recipientId)&&stamp(r.createdAt)&&
  (r.kind==="gift"?Boolean(cityInstantGiftStore(r.sku))&&r.amount===CITY_CATALOG[r.sku].price:
    r.kind==="cash"&&Number.isSafeInteger(r.amount)&&r.amount>=1&&r.amount<=1e6&&typeof r.purpose==="string"&&r.purpose.length<=90)&&
  (r.status==="pending"?r.resolvedAt===null&&r.receiptId===null:
    ["paid","declined"].includes(r.status)&&stamp(r.resolvedAt)&&r.resolvedAt>=r.createdAt&&
    (r.status==="paid"?token.test(r.receiptId):r.receiptId===null))))return null;
 return l.items;
}
const isPending=(r,at)=>r.status==="pending"&&r.createdAt<=at&&at-r.createdAt<2*DAY;
export function readCityMoneyRequests({world,worldId,roster,cityMs}){
 const known=new Set(residents(roster).map(c=>c.id));
 return (rows(world,worldId)||[]).filter(r=>r.createdAt<=cityMs&&known.has(r.recipientId)).slice(-32).map(r=>({
  id:r.id,recipientId:r.recipientId,kind:r.kind,amount:r.amount,sku:r.sku,purpose:r.purpose,title:r.kind==="gift"?CITY_CATALOG[r.sku].name:null,status:r.status==="pending"&&!isPending(r,cityMs)?"expired":r.status,
 }));
}
function draftText(c,r){
 if(r.kind==="cash"){
  if(c.id===citySofiaId)return "Макс, можешь перевести мне "+credits(r.amount)+" "+r.purpose+"? Спасибо, если получится.";
  return "Макс, выручишь? Нужно "+credits(r.amount)+" "+r.purpose+".";
 }
 const item=CITY_CATALOG[r.sku].name;
 return c.id===citySofiaId?"Макс, присмотрела одну вещь: "+item.toLocaleLowerCase("ru-RU")+". Стоит "+credits(r.amount)+". Подаришь мне?":
  "Макс, можно попросить подарок? Мне понравился товар «"+item+"» за "+credits(r.amount)+".";
}
export function createCityMoneyRequest({world,worldId,roster,cityMs,actorId,choice,source}){
 const old=rows(world,worldId),c=residents(roster).find(p=>p.id===actorId);
 if(!old||!c||!choice||!stamp(cityMs)||!stamp(cityMs+2*DAY)||typeof source!=="string")return null;
 const pending=old.find(r=>r.recipientId===actorId&&isPending(r,cityMs));
 if(pending)return {world,request:pending,text:draftText(c,pending)};
 if(old.filter(r=>isPending(r,cityMs)).length>=5)return null;
 const kind=choice[0],sku=kind==="gift"?choice[1]:undefined;
 const amount=sku?CITY_CATALOG[sku]?.price:choice[1];
 if(!Number.isSafeInteger(amount)||amount<=0||kind==="gift"&&!cityInstantGiftStore(sku)||!["gift","cash"].includes(kind))return null;
 const id=hash(worldId,actorId,"resident-money-request",source);
 if(old.some(r=>r.id===id))return null;
 const request={id,recipientId:actorId,kind,amount,...(sku?{sku}:{purpose:choice[2]}),createdAt:cityMs,status:"pending",resolvedAt:null,receiptId:null};
 return {world:{...world,living_world_chat_money_requests:{version:1,worldId,items:[...old,request].slice(-80)}},request,text:draftText(c,request)};
}
export function findCityMoneyRequest({world,worldId,id,actorId,cityMs}){
 return rows(world,worldId)?.find(r=>r.id===id&&r.recipientId===actorId&&isPending(r,cityMs))??null;
}
export function closeCityMoneyRequest({world,worldId,request,cityMs,receiptId=null}){
 const current=findCityMoneyRequest({world,worldId,id:request?.id,actorId:request?.recipientId,cityMs});
 if(!current||receiptId!==null&&!token.test(receiptId))return null;
 return {...world,living_world_chat_money_requests:{version:1,worldId,items:rows(world,worldId).map(r=>r.id!==current.id?r:{
  ...r,status:receiptId?"paid":"declined",resolvedAt:cityMs,receiptId})}};
}
export function askedCityMoneyChoice(text){
 if(/^(?:[\s\p{P}]*)(?:что (?:тебе купить|тебе подарить|хочешь в подарок)|какой подарок (?:ты хочешь|тебе купить)|может,? тебе что-нибудь купить)[\s\p{P}]*$/iu.test(text))return "gift";
 if(/^(?:[\s\p{P}]*)(?:тебе нужны деньги|нужны (?:ли тебе |тебе )?деньги|тебе помочь деньгами|сколько тебе (?:перевести|нужно денег))[\s\p{P}]*$/iu.test(text))return "cash";
 return null;
}
export function replyToCityMoneyQuestion({world,worldId,roster,cityMs,actorId,nonce,kind}){
 const n=parseInt(hash(worldId,actorId).slice(0,6),16)+Math.floor(cityMs/DAY);
 const choices=kind==="gift"?offers.mall:[...offers.gym,...offers.restaurant];
 const prompted=createCityMoneyRequest({world,worldId,roster,cityMs,actorId,choice:choices[n%choices.length],source:nonce});
 return prompted?{world:prompted.world,text:prompted.text,replyRef:"money:"+prompted.request.id}:null;
}
export function appendCityMoneyReceipt({world,worldId,roster,recipientId,cityMs,receipt,sku}){
 const person=residents(roster).find(p=>p.id===recipientId);
 if(!person||!token.test(receipt?.id)||!Number.isSafeInteger(receipt.amount))return null;
 const name=sku?CITY_CATALOG[sku].name:null,amount=credits(receipt.amount);
 const label=sku?"Подарок: "+name+" · "+amount+". Получен.":"Перевод: "+amount+". Зачислено.";
 const n=parseInt(receipt.id.slice(0,4),16)%3;
 const sofia=person.id===citySofiaId;
 const reaction=sku?(sofia?["Спасибо, любимый. Подарок уже у меня ❤️","Получила! Спасибо, Макс, мне очень приятно.","Макс, спасибо, что подумал обо мне. Подарок уже у меня."]:
  ["Подарок уже у меня, спасибо, Макс!","Спасибо, Макс. Подарок уже у меня.","Вот это сюрприз. Спасибо, Макс!"]):
  (sofia?["Макс, деньги пришли. Спасибо тебе ❤️","Вижу перевод. Спасибо, что выручил.","Деньги уже у меня. Спасибо, Макс."]:
  ["Перевод пришёл. Спасибо, Макс!","Макс, деньги уже на счёте. Спасибо.","Вижу поступление. Спасибо, что помог."]);
 let next=appendCityText({world,worldId,roster,senderId:"max",recipientId,eventKey:"money-receipt:"+receipt.id,cityMs,text:label});
 if(next===world)return null;
 return appendCityText({world:next,worldId,roster,senderId:recipientId,recipientId:"max",eventKey:"money-reaction:"+receipt.id,cityMs,
  text:reaction[n]});
}
export function advanceLiveMoney({world,worldId,roster,cityMs,realMs,advanceWallets}){
 const finance=financeRoster(roster,worldId,world.living_world_finance_player_id);
 if(!finance)return world;
 const result=advanceWallets({world,worldId,characters:finance.characters,cityMs,realMs});
 if(!result)return world;
 const state=result.state,prior=world.living_world_city_economy;
 const delta=state?recordPurchaseDelta({previous:world.living_world_city_inventory,economyBefore:prior,economyAfter:state,worldId,cityMs,realMs}):null;
 if(state&&!delta?.ok)return world;
 let next={...world,...(state?{living_world_city_economy:state,living_world_city_inventory:delta.state}:{}),
   ...(result.cursor!==undefined?{living_world_wallet_arrival_cursor:result.cursor}:{})};
 const current=rows(next,worldId),accounts=readEconomyAccounts(state??prior,worldId,realMs);
 if(!current||!accounts||result.cursor===undefined)return next;
 const day=Math.floor(cityMs/DAY);
 for(const a of (world.living_world_execution?.journal??[]).slice(-20).reverse()){
  if(a.type!=="arrive"||a.worldId!==worldId||a.revision<=(world.living_world_wallet_arrival_cursor??0)||a.revision>result.cursor||a.cityMs>cityMs||
    Math.floor(a.cityMs/DAY)!==day||!Number.isFinite(Date.parse(a.recordedAt))||realMs-Date.parse(a.recordedAt)>600000||Date.parse(a.recordedAt)>realMs)continue;
  const person=world.per_character?.[a.actorId];
  if(person?.public_location_id!==a.locationId||person.public_location_at!==a.recordedAt||person.living_world_trip_id||
      person.private_zone_id||person.shared_home_at||person.living_world_historical_public_at===a.recordedAt)continue;
  const menu=offers[getCityLocation(a.locationId)?.parent??a.locationId],p=residents(roster).find(r=>r.id===a.actorId),own=accounts.find(r=>r.actorId===a.actorId);
  if(!menu||!p||!own||current.some(x=>x.recipientId===p.id&&cityMs-x.createdAt<3*DAY)||current.some(x=>Math.floor(x.createdAt/DAY)===day))continue;
  const n=parseInt(hash(worldId,day,p.id).slice(0,6),16);
  const choice=menu[n%menu.length],cost=choice[0]==="cash"?choice[1]:CITY_CATALOG[choice[1]].price;
  if(choice[0]==="cash"&&own.balance>=cost||choice[0]==="gift"&&own.balance>=cost&&p.id!==citySofiaId&&n%4!==0)continue;
  const made=createCityMoneyRequest({world:next,worldId,roster,cityMs,actorId:p.id,choice,source:"arrival:"+a.revision});
  if(made&&made.world!==next){
   const withText=appendCityText({world:made.world,worldId,roster,senderId:p.id,recipientId:"max",cityMs,text:made.text,
     actionRef:"money:"+made.request.id,eventKey:"money-request:"+made.request.id});
   if(withText!==made.world)next=withText;
   break;
  }
 }
 return next;
}
