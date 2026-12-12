import {appendCityText} from "../city-text-inbox.js";
import {createHash} from "node:crypto";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {financeRoster} from "./finance-player.js";
import {readPlayerWallet,debitPlayerProjectGrant} from "./city-economy.js";
import {readOwnNamedPlan} from "./resident-life-plans.js";

const D=86_400_000, MAX=24;
const hex=value=>typeof value==="string"&&/^[a-f0-9]{32}$/u.test(value);
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8_640_000_000_000_000;
const digest=(...bits)=>createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0,32);
const projects=Object.freeze({
  civic_school:{id:"18061db0-feb5-47f2-8b84-e87becd1593b",category:"civic",institution:true,amount:2400000,title:"Школа: Ремонт учебных кабинетов",purpose:"Ремонт учебных кабинетов. Целевая заявка учреждения через секретаря.",ask:"Макс, поступила заявка от учреждения «Школа». Ремонт учебных кабинетов. Запрашиваемая сумма:"},
  civic_university:{id:"18061db0-feb5-47f2-8b84-e87becd1593b",category:"civic",institution:true,amount:4500000,title:"Университет: Оборудование учебной лаборатории",purpose:"Оборудование учебной лаборатории. Целевая заявка учреждения через секретаря.",ask:"Макс, поступила заявка от учреждения «Университет». Оборудование учебной лаборатории. Запрашиваемая сумма:"},
  civic_kindergarten:{id:"18061db0-feb5-47f2-8b84-e87becd1593b",category:"civic",institution:true,amount:1200000,title:"Детский сад: Обновление игровой площадки",purpose:"Обновление игровой площадки. Целевая заявка учреждения через секретаря.",ask:"Макс, поступила заявка от учреждения «Детский сад». Обновление игровой площадки. Запрашиваемая сумма:"},
  civic_hospital:{id:"18061db0-feb5-47f2-8b84-e87becd1593b",category:"civic",institution:true,amount:6800000,title:"Городская больница: Закупка медицинского оборудования",purpose:"Закупка медицинского оборудования. Целевая заявка учреждения через секретаря.",ask:"Макс, поступила заявка от учреждения «Городская больница». Закупка медицинского оборудования. Запрашиваемая сумма:"},
  civic_clinic:{id:"18061db0-feb5-47f2-8b84-e87becd1593b",category:"civic",institution:true,amount:3100000,title:"Поликлиника: Обновление диагностического кабинета",purpose:"Обновление диагностического кабинета. Целевая заявка учреждения через секретаря.",ask:"Макс, поступила заявка от учреждения «Поликлиника». Обновление диагностического кабинета. Запрашиваемая сумма:"},
  civic_utilities:{id:"18061db0-feb5-47f2-8b84-e87becd1593b",category:"civic",institution:true,amount:5200000,title:"Коммунальные службы: Ремонт городской инфраструктуры",purpose:"Ремонт городской инфраструктуры. Целевая заявка учреждения через секретаря.",ask:"Макс, поступила заявка от учреждения «Коммунальные службы». Ремонт городской инфраструктуры. Запрашиваемая сумма:"},
  roman_training:{
    id:"b8b7189f-29d0-4f06-8a43-d91912128f5f",plan:"tournament_training",category:"personal",amount:40_000,
    title:"Подготовка Романа к соревнованиям",purpose:"Дополнительные тренировки и стартовый взнос.",
  },
  alina_studio:{
    id:"5cd10d42-9b81-401b-91f1-ac6c96bdaf64",plan:"studio_search",category:"personal",amount:150_000,
    title:"Студия Алины",purpose:"Резерв на аренду и первое оборудование; договор ещё не подписан.",
  },
  city_park_lights:{
    id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",profile:"city-mayor",category:"civic",amount:650_000,
    title:"Освещение аллей городского парка",purpose:"Целевой взнос в бюджет обновления парка, не личный перевод мэру.",
  },
  restaurant_terrace:{
    id:"0129819b-5b1b-4509-bca6-8b4fc08f99ca",category:"business",amount:220_000,
    title:"Обновление террасы ресторана",role:"Владелец ресторана",
    purpose:"Новые столы, навес и освещение для террасы.",
  },
  cafe_terrace:{
    id:"a46fce3f-2f9c-4759-8283-0b7b31f6480a",profile:"maria_barista",category:"business",amount:90_000,
    title:"Защита террасы кафе от ветра",role:"Представитель кафе",
    purpose:"Мария передаёт заявку кафе на ветрозащитные экраны.",
  },
  mark_photo_show:{id:"7e04ae83-60ac-4260-9d50-799602c05762",profile:"mark_photographer",category:"business",amount:68_000,
    locations:["office","officework"],topic:"center",title:"Небольшая выставка Марка",purpose:"Печать серии фотографий и аренда стендов.",
    ask:"Макс, хочу собрать небольшую выставку. Съёмка на мне, а на печать и стенды нужно"},
  daria_city_report:{id:"99b2b099-9d7a-4bf1-84ad-6ae826d25461",profile:"city-journalist",category:"personal",amount:44_000,
    locations:["office","officework"],title:"Серия городских интервью",purpose:"Запись и монтаж серии интервью.",
    ask:"Макс, есть идея для серии интервью о городе. На запись и монтаж нужно"},
  elena_open_workout:{id:"c33d8f4a-3e72-416e-9d06-60e1530527fd",profile:"elena_reception",category:"business",amount:32_000,
    locations:["gym","reception","gymstudio"],topic:"gym",title:"Открытая тренировка",purpose:"Инвентарь и организация пробного занятия.",
    ask:"Макс, хочу предложить залу открытое занятие для новичков. На инвентарь и организацию нужно"},
  olga_courtyard_sketch:{id:"f7fe1c04-2389-483b-b6ea-1ffde5039b47",profile:"olga_neighbor",category:"personal",amount:55_000,
    locations:["residential","resyard","reswalk"],title:"Эскиз обновления двора",purpose:"Замеры, план двора и первые эскизы.",
    ask:"Макс, хочу предложить соседям план для нашего двора. Для замеров и эскизов нужно"},
});
const phases=new Set(["pending","funded","declined"]);
const idFor=(worldId,projectKey,scopeId)=>digest(worldId,"project-funding",projectKey,scopeId);
const validProjectTag=s=>typeof s==="string"&&Object.hasOwn(projects,s);
function readRows(world,worldId){
  const raw=world?.living_world_project_funding;
  if(raw==null)return [];
  if(raw.version!==1||raw.worldId!==worldId||!Array.isArray(raw.items)||raw.items.length>MAX)return null;
  const seen=new Set();
  for(const row of raw.items){
    const definition=validProjectTag(row?.projectKey)?projects[row.projectKey]:null;
    if(!definition||row.requesterId!==definition.id||row.amount!==definition.amount||
      ((definition.plan||definition.locations)?!hex(row.scopeId):row.scopeId!=="canonical")||row.id!==idFor(worldId,row.projectKey,row.scopeId)||seen.has(row.id)||
      !stamp(row.createdAt)||!stamp(row.expiresAt)||row.expiresAt<=row.createdAt||!phases.has(row.status))return null;
    if(row.status==="pending"?row.decidedAt!==null:(!stamp(row.decidedAt)||row.decidedAt<row.createdAt||row.decidedAt>=row.expiresAt))return null;
    if(row.status==="funded"?!hex(row.receiptId):row.receiptId!==null)return null;
    seen.add(row.id);
  }
  return raw.items;
}
function recentFundingVisit(world,worldId,def,cityMs){
 const entries=world.living_world_execution?.journal;
 if(!Array.isArray(entries)||entries.length>128)return null;
 return entries.filter(e=>e?.worldId===worldId&&e.actorId===def.id&&e.type==="arrive"&&
   typeof e.id==="string"&&/^lw-[1-9][0-9]{0,15}$/u.test(e.id)&&def.locations.includes(e.locationId)&&
   stamp(e.cityMs)&&e.cityMs<=cityMs&&e.cityMs>=cityMs-2*D)
  .sort((a,b)=>b.cityMs-a.cityMs||String(b.id).localeCompare(a.id))[0]||null;
}
const isAdult=c=>/^\d{1,3}$/u.test(String(c?.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const profileOf=c=>c?.citySchedule?.profile_key??c?.profile_key;
function definitionEligible(def,characters,world){
 const items=characters.filter(c=>String(c?.id)===def.id&&isAdult(c)&&(!def.profile||profileOf(c)===def.profile));
 return items.length===1&&!world.per_character?.[def.id]?.living_world_vacation_id;
}
const outputLedger=(worldId,items)=>({version:1,worldId,items});
export function advanceProjectFunding({world,worldId,characters,cityMs,realMs}={}){
 if(!worldId||!stamp(cityMs)||!stamp(realMs)||!Array.isArray(characters)||!world||
    cityClockPending(world)||readCityClock(world.city_clock)?.paused||world.pending_incoming_call)return world;
 const f=financeRoster(characters,worldId,world.living_world_finance_player_id);
 if(!f||!readPlayerWallet({...f,worldId,realMs,previous:world.living_world_city_economy})?.imbaEnabled)return world;
 const rows=readRows(world,worldId);if(!rows)return world;
 const items=[...rows];
 for(const [projectKey,def] of Object.entries(projects)){
   if(def.locations||items.length>=MAX||!definitionEligible(def,characters,world))continue;
   if(def.institution&&items.some(r=>projects[r.projectKey]?.institution&&r.createdAt>cityMs-2*D))continue;
   const plan=def.plan?readOwnNamedPlan({world,worldId,actorId:def.id,cityMs}):null;
   if(def.plan&&(!plan||plan.kind!==def.plan||plan.step>=3||cityMs>=plan.dueAt))continue;
   const scopeId=plan?.id||"canonical", id=idFor(worldId,projectKey,scopeId);
   if(items.some(r=>r.id===id))continue;
   const expiresAt=Math.min(cityMs+5*D,plan?.dueAt??Infinity);
   if(!stamp(expiresAt)||expiresAt<=cityMs)continue;
   items.push({id,projectKey,scopeId,requesterId:def.id,amount:def.amount,createdAt:cityMs,expiresAt,
    status:"pending",decidedAt:null,receiptId:null});
 }
 // Only confirmed arrivals trigger these new proposals; never create a debit
 // or claim a problem or completed work. At most one new proposal per city day.
 if(items.length<MAX&&!items.some(r=>projects[r.projectKey]?.locations&&r.createdAt>cityMs-D)){
   const next=Object.entries(projects).filter(([key,def])=>def.locations&&
     definitionEligible(def,characters,world)&&!items.some(r=>r.projectKey===key||r.requesterId===def.id&&r.status==="pending"&&r.expiresAt>cityMs))
    .map(([key,def])=>({key,def,visit:recentFundingVisit(world,worldId,def,cityMs)}))
    .filter(x=>x.visit).sort((a,b)=>b.visit.cityMs-a.visit.cityMs||a.key.localeCompare(b.key))[0];
   if(next&&stamp(cityMs+3*D)){
    const scopeId=digest(worldId,"funding-visit",next.visit.id,next.visit.actorId,next.visit.cityMs);
    items.push({id:idFor(worldId,next.key,scopeId),projectKey:next.key,scopeId,requesterId:next.def.id,
      amount:next.def.amount,createdAt:cityMs,expiresAt:cityMs+3*D,status:"pending",decidedAt:null,receiptId:null});
   }
 }
 return items.length===rows.length?world:appendProjectFundingMessages({world:{...world,living_world_project_funding:outputLedger(worldId,items)},worldId,roster:characters,cityMs});
}
export function readProjectFunding({world,worldId,cityMs}={}){
 if(!stamp(cityMs))return [];
 const rows=readRows(world,worldId)||[];
 return rows.filter(r=>r.createdAt<=cityMs).map(r=>{
  const d=projects[r.projectKey];
  const current=d.plan?readOwnNamedPlan({world,worldId,actorId:r.requesterId,cityMs}):null;
  const ended=r.expiresAt<=cityMs||d.plan&&(!current||current.id!==r.scopeId||current.step>=3||current.dueAt<=cityMs);
  return {id:r.id,requesterId:r.requesterId,title:d.title,purpose:d.purpose,category:d.category,
    ...(d.role?{role:d.role}:{}),amount:r.amount,
   status:r.status==="pending"&&ended?"expired":r.status};
 });
}
export function resolveProjectFunding({world,worldId,characters,playerId,cityMs,realMs,sequence,requestId,decision}={}){
 const fail=reason=>({ok:false,reason,world});
 if(!hex(requestId)||!["fund","decline"].includes(decision)||!stamp(cityMs)||!stamp(realMs)||!Array.isArray(characters)||!world||cityClockPending(world))
   return fail("invalid_request");
 const rows=readRows(world,worldId),row=rows?.find(r=>r.id===requestId);
 if(!row||row.status!=="pending"||row.createdAt>cityMs||row.expiresAt<=cityMs)return fail("project_request_unavailable");
 const definition=projects[row.projectKey];
 if(!definitionEligible(definition,characters,world))return fail("project_request_unavailable");
 if(definition.plan){
   const plan=readOwnNamedPlan({world,worldId,actorId:definition.id,cityMs});
   if(!plan||plan.id!==row.scopeId||plan.kind!==definition.plan||plan.step>=3||cityMs>=plan.dueAt)return fail("project_request_unavailable");
 }
 const wallet=readPlayerWallet({previous:world.living_world_city_economy,worldId,playerId,characters,realMs});
 if(!wallet?.imbaEnabled)return fail("project_request_unavailable");
 let transaction=null;
 if(decision==="fund"){
   transaction=debitPlayerProjectGrant({previous:world.living_world_city_economy,characters,worldId,playerId,
     grantId:requestId,amount:row.amount,cityMs,realMs,sequence});
   if(!transaction.ok)return fail(transaction.reason);
 }
 const updated=rows.map(r=>r.id===requestId?{...r,status:transaction?"funded":"declined",decidedAt:cityMs,receiptId:transaction?.receipt.id??null}:r);
 return {ok:true,world:{...world,living_world_project_funding:outputLedger(worldId,updated),
  ...(transaction?{living_world_city_economy:transaction.state}:{})},receipt:transaction?.receipt??null};
}
export function readMaxSponsorStatus({world,worldId,cityMs,publicOnly=false}={}){
 const funded=readProjectFunding({world,worldId,cityMs}).filter(r=>r.status==="funded"&&(!publicOnly||r.category!=="personal"));
 const categories=new Set(funded.map(r=>r.category));
 const title=!funded.length?"Нет профинансированных проектов":
   (categories.size>=2&&funded.length>=3)?"Городской меценат":
   categories.has("civic")?"Спонсор развития города":"Спонсор местных проектов";
 return {title,projects:funded.length,total:funded.reduce((sum,r)=>sum+r.amount,0)};
}
export function readSponsorshipSignals({world,worldId,actorId,cityMs}={}){
 const funded=readProjectFunding({world,worldId,cityMs}).filter(r=>r.status==="funded");
 const publicCount=funded.filter(r=>r.category!=="personal").length;
 const direct=funded.filter(r=>r.requesterId===String(actorId)).length;
 return {recognition:Math.min(100,publicCount*18),respect:Math.min(100,publicCount*12+direct*8),
  loyalty:Math.min(30,direct*10)};
}

export function readPublicProjectFundingNews({world,worldId,cityMs}={}){
 if(!stamp(cityMs))return [];
 return (readRows(world,worldId)||[]).filter(r=>(r.status==="funded"||r.status==="declined"&&projects[r.projectKey].institution)&&r.decidedAt<=cityMs&&
   cityMs-r.decidedAt<=14*D&&projects[r.projectKey].category!=="personal")
  .sort((a,b)=>b.decidedAt-a.decidedAt).slice(0,5).map(r=>{
    const d=projects[r.projectKey];
    return {key:"grant-"+r.id,at:r.decidedAt,title:(r.status==="declined"?"Макс отклонил заявку: ":"Макс поддержал проект: ")+d.title,
      text:r.status==="declined"?"Финансирование Максом не одобрено. Учреждению предстоит искать другие источники. "+d.purpose:"Подтверждён целевой игровой взнос. "+d.purpose+" Деньги выделены, но работы ещё не подтверждены.",
      discussionTopic:d.topic||(d.category==="civic"?"cityhall":r.projectKey==="cafe_terrace"?"cafe":"restaurant")};
  });
}

export function formatProjectFundingContext({world,worldId,actorId,cityMs}={}){
 const status=readMaxSponsorStatus({world,worldId,cityMs,publicOnly:true});
 const own=readProjectFunding({world,worldId,cityMs}).filter(r=>r.requesterId===String(actorId));
 if(!own.length&&!status.projects)return "";
 const lines=own.slice(-3).map(r=>
   r.status==="funded"?"Макс выделил целевой игровой бюджет на проект «"+r.title+"». Помни, зачем он помог. Это не личный перевод, не выполнение проекта и не изменение чувств.":
   r.status==="pending"?(r.role==="Владелец ресторана"?"В этом городском проекте ты выступаешь как владелец ресторана. ":"")+"Ты отправил(а) Максу игровую заявку: «"+r.title+"». "+r.purpose+" Если уместно, можешь кратко сказать о ней и предложить ответить здесь в переписке. Деньги ещё не выделены; не дави.":
   r.status==="declined"?"Заявку «"+r.title+"» Макс отклонил. Не попрошайничай повторно и не выдумывай причину.":"Заявка на проект «"+r.title+"» истекла без оплаты.");
 const signals=readSponsorshipSignals({world,worldId,actorId,cityMs});
 if(signals.loyalty)lines.push("Подтверждённая поддержка повысила твою готовность доверять Максу и сотрудничать; это не обязанность и не романтический интерес.");
 if(status.projects)lines.push("В городе известно, что Макс — "+status.title.toLocaleLowerCase("ru-RU")+
    ". Учитывай репутацию только когда это уместно. Не выдумывай размер его капитала, частные взносы или влияние на чувства.");
 return lines.join(" ");
}


const creditText=amount=>new Intl.NumberFormat("ru-RU").format(amount).replace(/\u00a0|\u202f/gu," ");
export const projectCreditText=creditText;
export function appendProjectFundingMessages({world,worldId,roster,cityMs}){
 const rows=readRows(world,worldId)||[];
 const pending=readProjectFunding({world,worldId,cityMs}).filter(r=>r.status==="pending");
 let next=world;
 for(const grant of pending){
  const row=rows.find(r=>r.id===grant.id);
  const def=row&&projects[row.projectKey];
  const text=def?.ask?def.ask+" "+creditText(grant.amount)+" игровых кредитов. Сможешь помочь? Заявка открыта до "+
    new Date(row.expiresAt).toISOString().slice(5,16).replace("T"," ")+" по часам Города. Ответь «да» или «нет».":
    "Макс, нужна твоя помощь. Проект: «"+grant.title+"». "+grant.purpose+
    " Нужно "+creditText(grant.amount)+" игровых кредитов. Сможешь выделить эту сумму? Ответь «да» или «нет».";
  next=appendCityText({world:next,worldId,roster,senderId:grant.requesterId,recipientId:"max",
   eventKey:"project:"+grant.id,cityMs:row?.createdAt,projection:true,text});
 }
 return next;
}
