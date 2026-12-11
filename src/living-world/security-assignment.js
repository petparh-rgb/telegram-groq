import {createHash} from "node:crypto";
import {getCityLocation,formatCityClock} from "../city-navigation.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {appendCityText,isLatestCityTextRef} from "../city-text-inbox.js";
import {applyCommercePhoneAction} from "./commerce-phone.js";
import {projectCreditText} from "./project-funding.js";
import {readSecurityObservations} from "./live-activity.js";
import {projectSofiaHotelVisit} from "./hotel-booking.js";

export const SECURITY_FIELD="living_world_security_assignment";
export const SECURITY_PROFILE="max-personal-security";
const HOUR=3600000, QUOTE=6*HOUR, BUDGET=25000, DAY_SHIFT=24*HOUR, SHORT_SHIFT=2*HOUR;
const duration=r=>r.durationMs??SHORT_SHIFT;
const id=v=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const clock=at=>formatCityClock(new Date(at));
const name=v=>String(v||"").replace(/[\r\n]/gu," ").slice(0,80).trim();
const adult=p=>id(p?.id)&&/^\d{1,3}$/u.test(String(p.age))&&+p.age>=18&&+p.age<=120;
const request=/следи.{0,30}софи|проследи.{0,30}софи|понаблюдай.{0,30}софи|наблюдени.{0,30}софи|проверь.{0,30}софи/u;
const hotelAsk=/(?:проверь|узнай|разберись|достань|найди).{0,55}(?:гостиниц|отел)|(?:гостиниц|отел).{0,55}(?:камер|запис)/u;
const pay=/^(?:да|согласен|оплати|оплатить|переведи|одобряю|даю)[\s!.,]*$/u;
const payAmount=/^(?:оплати(?:ть)?|переведи|даю|одобряю|да)[ ,]+([\d \u00a0\u202f]+)(?:\s+кредит(?:ов|а)?)?[\s!.]*$/u;
const refuse=/^(?:нет|отмена|отмени(?: поручение)?|не надо)[\s!.]*$/u;
const status=/^(?:статус|как продвигается|что с поручением|отчет|открой флешку|что на флешке)[\s?!.,]*$/u;
const normalize=v=>String(v||"").trim().toLowerCase().replace(/ё/gu,"е");
export const isSecurityMessage=v=>{const t=normalize(v);return request.test(t)||hotelAsk.test(t)||pay.test(t)||payAmount.test(t)||refuse.test(t)||status.test(t);};
function participant(roster){const people=roster?.filter(p=>adult(p)&&p.citySchedule?.profile_key===SECURITY_PROFILE);return people?.length===1?people[0]:null;}
function read(world,worldId){
 const r=world?.[SECURITY_FIELD];
 return r?.version===1&&r.worldId===worldId&&id(r.guardId)&&r.sofiaId===citySofiaId&&r.amount===BUDGET&&
  /^[a-f0-9]{32}$/u.test(r.id)&&["quoted","working","reported","declined"].includes(r.status)&&time(r.quotedAt)&&
  (r.durationMs===undefined||r.durationMs===SHORT_SHIFT||r.durationMs===DAY_SHIFT&&!r.mode)&&
  (["quoted","declined"].includes(r.status)||time(r.start)&&time(r.realStart)&&time(r.due)&&r.due-r.start===duration(r))&&
  (!r.mode||r.mode==="hotel"&&hotelFact(r.hotelLead)&&r.hotelLead.at<=r.quotedAt)&&
  Array.isArray(r.observations)&&r.observations.length<=7&&r.observations.every(x=>typeof x?.key==="string"&&time(x.at)&&typeof x.text==="string"&&x.text.length<=300)?r:null;
}
export function securityWorkDue(world,worldId){
 return read(world,worldId)?.status==="working";
}
const hotelFact=v=>typeof v?.key==="string"&&v.key.startsWith("hotel-")&&time(v.at)&&typeof v.text==="string"&&v.text.length<=300;
const hotelObservation=v=>({key:"hotel-"+Date.parse(v.startsAt),at:Date.parse(v.startsAt),
 text:"Стойка регистрации: подтверждено заселение Софии. Вместе с ней отмечен гость: "+name(v.partners[0])+". Что происходило в номере, неизвестно."});
const quote=r=>"Макс, "+(r.mode==="hotel"?"проверю запись гостиницы.":"беру поручение.")+" На расходы, в том числе возможные взятки, нужны "+projectCreditText(r.amount)+" игровых кредитов. Отчёт пришлю через "+(duration(r)===DAY_SHIFT?"24 игровых часа":"2 игровых часа")+" после оплаты. Если согласен, напиши «Оплатить 25 000».";
const ref=r=>"security:"+r.id;
const put=(world,r)=>({...world,[SECURITY_FIELD]:r});
const report=r=>{
 const facts=r.observations.map(x=>{const line=clock(x.at)+" — "+x.text;return line.length>144?line.slice(0,141)+"…":line;});
 return ["Макс, вот что удалось подтвердить за время поручения.",...(facts.length?facts:["Ничего надёжного за это время не нашёл. Это не значит, что ничего не происходило."]),
 ...(r.hotelAt?["По гостинице есть отметка о заселении. Напиши «Открой флешку», чтобы прочитать сводку из записи стойки."]:[])].join("\n");
};

export function resolveSecurityChat({world,worldId,roster,cityMs,realMs,payload,canAct,financeEnabled}){
 if(!time(cityMs)||!time(realMs))return null;
 const guard=participant(roster), sofia=roster?.find(p=>p.id===citySofiaId&&adult(p));
 if(!guard||!sofia||payload.recipient!==guard.id)return null;
 const t=normalize(payload.message), old=read(world,worldId), r=old?.guardId===guard.id?old:null;
 const foundHotel=r?.observations.find(x=>x.key.startsWith("hotel-"));
 if(/^открой флешку|^что на флешке/u.test(t))
  return {world,text:r?.status==="reported"&&foundHotel
   ?"Флешка · гостиница · "+clock(foundHotel.at)+". "+foundHotel.text+" Внутри номера камер нет; других подтверждённых деталей нет."
   :"Подтверждённой записи по гостинице для этого поручения нет."};
 if(status.test(t)){
  if(r?.status==="working")return {world,text:"Поручение в работе. Отчёт будет к "+clock(r.due)+" по времени города."};
  if(r?.status==="reported")return {world,text:report(r)};
  if(r?.status==="quoted"&&cityMs-r.quotedAt<QUOTE)return {world,text:quote(r),replyRef:ref(r)};
  return {world,text:"Активного поручения нет, Макс."};
 }
 if(request.test(t)||hotelAsk.test(t)){
  if(!financeEnabled)return {world,text:"Банк сейчас недоступен. Ничего не списано."};
  if(!canAct)return {world,text:"Сейчас новое поручение недоступно. Если открыта сцена или город на паузе, вернись в город. Ничего не списано."};
  if(r?.status==="working")return {world,text:"Я уже занимаюсь этим. Отчёт к "+clock(r.due)+". Второй оплаты не нужно."};
  const hotel=hotelAsk.test(t);
  const recentHotel=hotel&&projectSofiaHotelVisit({world,worldId,sofiaId:sofia.id,roster,cityMs})
   .find(v=>Date.parse(v.startsAt)>=cityMs-24*HOUR);
  if(hotel&&!recentHotel)return {world,text:"За последние игровые сутки нет подтверждённого заселения Софии. За пустой отчёт платить не надо."};
  const item=r?.status==="quoted"&&Boolean(r.mode)===hotel&&duration(r)===(hotel?SHORT_SHIFT:DAY_SHIFT)&&cityMs>=r.quotedAt&&cityMs-r.quotedAt<QUOTE?r:{version:1,worldId,guardId:guard.id,sofiaId:sofia.id,
    id:createHash("sha256").update(worldId+":"+guard.id+":"+payload.nonce).digest("hex").slice(0,32),
    status:"quoted",quotedAt:cityMs,amount:BUDGET,durationMs:hotel?SHORT_SHIFT:DAY_SHIFT,observations:[],...(recentHotel?{mode:"hotel",hotelLead:hotelObservation(recentHotel)}:{})};
  return {world:put(world,item),text:quote(item),replyRef:ref(item)};
 }
 const match=payAmount.exec(t);
 if(!pay.test(t)&&!match&&!refuse.test(t))return null;
 if(!r||r.status!=="quoted"||!isLatestCityTextRef({world,worldId,senderId:guard.id,recipientId:"max",ref:ref(r)})){
  if(match||/^(?:оплати|оплатить|переведи)/u.test(t))return {world,text:r?.status==="working"?"Перевод по этому поручению уже получен. Ничего повторно не списано.":"Актуальной сметы нет. Напиши «Статус», чтобы её запросить. Ничего не списано."};
  return null;
 }
 if(refuse.test(t))return {world:put(world,{...r,status:"declined"}),text:"Понял, не начинаю. Ничего не списано."};
 if(cityMs<r.quotedAt||cityMs-r.quotedAt>=QUOTE)return {world,text:"Смета устарела. Попроси меня заново; ничего не списано."};
 if(match&&Number(match[1].replace(/\s/gu,""))!==r.amount)return {world,text:"Сумма по заявке 25 000. Ничего не списано. "+quote(r),replyRef:ref(r)};
 if(!financeEnabled||!canAct||!time(cityMs+duration(r)))return {world,text:"Банк сейчас не проводит перевод. Ничего не списано.",replyRef:ref(r)};
 const result=applyCommercePhoneAction({world,worldId,characters:roster,cityMs,realMs,request:{action:"transfer",
  revision:world.living_world_phone_revision??0,payload:{recipientId:guard.id,amount:r.amount}}});
 if(!result.ok)return {world,text:"Перевод не прошёл. Проверь счёт и попробуй снова. Ничего не списано.",replyRef:ref(r)};
 const receipt=result.world.living_world_city_economy?.accounts?.find(a=>a.actorId===result.world.living_world_finance_player_id)?.journal?.at(-1);
 if(receipt?.kind!=="transfer_out"||receipt.counterpartyId!==guard.id||receipt.amount!==r.amount||receipt.realAt!==realMs)
  return {world,text:"Банк не смог подтвердить перевод. Ничего не списано.",replyRef:ref(r)};
 const item={...r,status:"working",start:cityMs,realStart:realMs,due:cityMs+duration(r),receiptId:receipt.id};
 return {world:put(result.world,item),text:"Банк: переведено "+projectCreditText(r.amount)+" игровых кредитов. Квитанция № "+receipt.id.slice(0,8)+".\nПолучил, Макс. Отчёт к "+clock(item.due)+" по времени города."};
}

export function advanceSecurityAssignment({world,worldId,roster,cityMs,realMs,collectOnly=false}){
 const r=read(world,worldId);
 if(r?.status!=="working"||!time(cityMs)||!time(realMs)||cityMs<r.start||realMs<r.realStart||cityClockPending(world)||readCityClock(world.city_clock)?.paused||
  participant(roster)?.id!==r.guardId||!roster.some(p=>adult(p)&&p.id===r.sofiaId))return world;
 const hints=r.mode==="hotel"?[r.hotelLead]:readSecurityObservations({world,worldId,roster,actorId:r.sofiaId,realMs,fromReal:r.realStart,fromCity:r.start,toCity:Math.min(r.due,cityMs)});
 const visits=projectSofiaHotelVisit({world,worldId,sofiaId:r.sofiaId,roster,cityMs});
 const h=visits.find(v=>Date.parse(v.startsAt)>r.start&&Date.parse(v.startsAt)<=Math.min(r.due,cityMs));
 if(h&&r.mode!=="hotel")hints.push(hotelObservation(h));
 let observations=[...new Map([...r.observations,...hints].map(x=>[x.key,x])).values()]
  .sort((a,b)=>a.at-b.at||a.key.localeCompare(b.key));
 if(observations.length>7){
  const hotels=observations.filter(x=>x.key.startsWith("hotel-")).slice(-1);
  const rest=observations.filter(x=>!x.key.startsWith("hotel-"));
  const landmarks=duration(r)===DAY_SHIFT?[rest[0],rest.findLast(x=>/ночной клуб/iu.test(x.text))].filter(Boolean):[];
  const kept=new Map([...hotels,...landmarks].map(x=>[x.key,x]));
  for(const x of [...rest].reverse()){
   if(kept.size>=7)break;
   kept.set(x.key,x);
  }
  observations=[...kept.values()].sort((a,b)=>a.at-b.at||a.key.localeCompare(b.key));
 }
 if(cityMs<r.due||collectOnly){
  if(JSON.stringify(observations)===JSON.stringify(r.observations))return world;
  return put(world,{...r,observations});
 }
 const completed={...r,observations,status:"reported",reportedAt:cityMs,hotelAt:observations.find(x=>x.key.startsWith("hotel-"))?.at??null};
 const next=appendCityText({world:put(world,completed),worldId,roster,senderId:r.guardId,recipientId:"max",
  text:report(completed),cityMs,eventKey:"security-report:"+r.id});
 return next.city_text_inbox!==world.city_text_inbox?next:world;
}
