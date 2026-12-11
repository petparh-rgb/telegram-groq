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
      (definition.plan?!hex(row.scopeId):row.scopeId!=="canonical")||row.id!==idFor(worldId,row.projectKey,row.scopeId)||seen.has(row.id)||
      !stamp(row.createdAt)||!stamp(row.expiresAt)||row.expiresAt<=row.createdAt||!phases.has(row.status))return null;
    if(row.status==="pending"?row.decidedAt!==null:(!stamp(row.decidedAt)||row.decidedAt<row.createdAt||row.decidedAt>=row.expiresAt))return null;
    if(row.status==="funded"?!hex(row.receiptId):row.receiptId!==null)return null;
    seen.add(row.id);
  }
  return raw.items;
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
   if(items.length>=MAX||!definitionEligible(def,characters,world))continue;
   const plan=def.plan?readOwnNamedPlan({world,worldId,actorId:def.id,cityMs}):null;
   if(def.plan&&(!plan||plan.kind!==def.plan||plan.step>=3||cityMs>=plan.dueAt))continue;
   const scopeId=plan?.id||"canonical", id=idFor(worldId,projectKey,scopeId);
   if(items.some(r=>r.id===id))continue;
   const expiresAt=Math.min(cityMs+5*D,plan?.dueAt??Infinity);
   if(!stamp(expiresAt)||expiresAt<=cityMs)continue;
   items.push({id,projectKey,scopeId,requesterId:def.id,amount:def.amount,createdAt:cityMs,expiresAt,
    status:"pending",decidedAt:null,receiptId:null});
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
 return (readRows(world,worldId)||[]).filter(r=>r.status==="funded"&&r.decidedAt<=cityMs&&
   cityMs-r.decidedAt<=14*D&&projects[r.projectKey].category!=="personal")
  .sort((a,b)=>b.decidedAt-a.decidedAt).slice(0,5).map(r=>{
    const d=projects[r.projectKey];
    return {key:"grant-"+r.id,at:r.decidedAt,title:"Макс поддержал проект: "+d.title,
      text:"Подтверждён целевой игровой взнос. "+d.purpose+" Деньги выделены, но работы ещё не подтверждены.",
      discussionTopic:d.category==="civic"?"cityhall":r.projectKey==="cafe_terrace"?"cafe":"restaurant"};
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
  const at=rows.find(r=>r.id===grant.id)?.createdAt;
  next=appendCityText({world:next,worldId,roster,senderId:grant.requesterId,recipientId:"max",
   eventKey:"project:"+grant.id,cityMs:at,text:"Макс, нужна твоя помощь. Проект: «"+grant.title+"». "+grant.purpose+
    " Нужно "+creditText(grant.amount)+" игровых кредитов. Сможешь выделить эту сумму? Ответь «да» или «нет»."});
 }
 return next;
}
