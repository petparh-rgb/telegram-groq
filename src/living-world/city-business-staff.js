import {isMunicipalBank} from "./municipal-bank-sale.js";
import {getCityZoneRoutine} from "../city-routines.js";
import {cityBusinessListing,businessMarket} from "./business-market-catalog.js";
import {getCityLocation} from "../city-navigation.js";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {readSofiaCareer} from "./sofia-career.js";
import {projectWorldLocation} from "../city-world-location.js";
import {appendCityText} from "../city-text-inbox.js";
import {readEconomyAccounts} from "./city-economy.js";

export const businessStaffField="city_business_staff";
const H=3600000,DAY=24*H,memberLimit=24;
const key=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,80}$/u.test(id)&&!["constructor","prototype","__proto__"].includes(id);
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const day=ms=>Math.floor(ms/DAY);
const actor=p=>String(p?.id??"");
const adult=p=>key(actor(p))&&/^\d{1,3}$/u.test(String(p.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120;
const npc=p=>adult(p)&&!["макс","max"].includes(String(p.name??"").trim().toLowerCase());
const kindValid=k=>["hire","fire","assign","remove","appoint_deputy"].includes(k);
const baseWork=/работ|смен|при[её]м|обслужив|консультир|касс|ресепшен|выступ|репетиц|тренир/iu;
const employmentByProfile={
 "city-banker":"bank","city-bank-teller":"bank","city-bank-adviser":"bank",
 "stripclub-manager":"stripclub","stripclub-bartender":"stripclub","stripclub-dancer-nika":"stripclub","stripclub-dancer-maya":"stripclub",
 denis_bartender:"nightclub",nikita_dj:"nightclub",elena_reception:"gym",sergey_coach:"gym",
 maria_barista:"cafe",pavel_waiter:"restaurant",kristina_shop:"shops","night-park-timur":"restaurant",
};
const hiringWorkplace=new Set(["bank","gym","cafe","restaurant","nightclub","stripclub","bar","hotel","cinema","mall","shops","foodcourt","business-center","model-agency"]);
const bosses=new Set(["city-banker","stripclub-manager"]);
const listed=id=>cityBusinessListing(id)?.kind==="business_purchase"?cityBusinessListing(id):null;
const ledger=(world,worldId)=>{
 const s=world?.[businessStaffField];
 return s?.worldId===worldId&&s.entries&&typeof s.entries==="object"&&!Array.isArray(s.entries)?
  s:{worldId,entries:{}};
};
const put=(world,l,id,entry)=>({...world,[businessStaffField]:{...l,entries:{...l.entries,[id]:entry}}});
const belongs=(id,place)=>{
 const listing=listed(id),loc=getCityLocation(place);
 if(!listing||!loc)return false;
 const exact=Object.values(businessMarket).find(b=>b.locationId===loc.id);
 return exact?exact.id===id:loc.parent===listing.locationId;
};
export function registeredEmployer(person){
 const p=person?.staffOriginalSchedule??person?.citySchedule;
 if(p&&Object.hasOwn(employmentByProfile,p.profile_key))return employmentByProfile[p.profile_key];
 if(!p||!baseWork.test(p.schedule_activity??""))return null;
 return [...hiringWorkplace].find(id=>belongs(id,p.schedule_location))??null;
}
export function readBusinessAuthority(world,worldId,listingId,cityMs){
 if(!listed(listingId)||!time(cityMs))return null;
 const titles=world?.city_owned_businesses,e=titles?.worldId===worldId?titles.entries?.[listingId]:null;
 if(e&&time(e.since)&&e.since<=cityMs&&key(titles.ownerId)){
  if(e.transferredAt===undefined)return {ownerId:titles.ownerId,since:e.since,legacyManager:e.managerId??null};
  if(time(e.transferredAt)&&e.transferredAt<=cityMs&&key(e.recipientId))return {ownerId:e.recipientId,since:e.transferredAt,legacyManager:null};
 }
 if(listingId==="model-agency"){
  const a=readSofiaCareer(world,worldId).agency;
  if(a?.ownerId===citySofiaId&&time(a.openedAt)&&a.openedAt<=cityMs)return {ownerId:citySofiaId,since:a.openedAt,legacyManager:null};
 }
 return null;
}
function initial({listingId,roster,authority}){
 const team=roster.filter(p=>npc(p)&&actor(p)!==authority.ownerId&&registeredEmployer(p)===listingId).slice(0,memberLimit);
 const managerId=authority.legacyManager??actor(team.find(p=>bosses.has(p.citySchedule?.profile_key)))??null;
 const employees=Object.fromEntries(team.map(p=>[actor(p),{since:authority.since,source:"existing"}]));
 if(key(managerId)&&!Object.hasOwn(employees,managerId)&&roster.some(p=>npc(p)&&actor(p)===managerId))
    employees[managerId]={since:authority.since,source:"existing"};
 return {employees,former:{},managerId:managerId||null,lastDecisionAt:null,sequence:0,history:[]};
}
function staffState({world,worldId,listingId,roster,authority}){
 const s=ledger(world,worldId);
 const e=Object.hasOwn(s.entries,listingId)?s.entries[listingId]:null;
 return e??initial({listingId,roster,authority});
}
export function readBusinessTeam({world,worldId,listingId,roster=[],cityMs}){
 const authority=readBusinessAuthority(world,worldId,listingId,cityMs);
 if(!authority)return null;
 const e=staffState({world,worldId,listingId,roster,authority});
 const employees=Object.keys(e.employees).filter(id=>id!==authority.ownerId&&roster.some(p=>npc(p)&&actor(p)===id));
 return {ownerId:authority.ownerId,managerId:employees.includes(e.managerId)?e.managerId:null,
  employees:employees.map(id=>({id,role:id===e.managerId?"manager":"employee"}))};
}
export function initializeBusinessStaff({world,worldId,listingId,roster,cityMs}){
 const s=ledger(world,worldId),authority=readBusinessAuthority(world,worldId,listingId,cityMs);
 return !authority||Object.hasOwn(s.entries,listingId)?world:put(world,s,listingId,initial({listingId,roster,authority}));
}
export function applyOwnedStaffDecision({world,worldId,listingId,ownerId,roster,cityMs,kind,workerId,reason="owner_choice",actingManagerId=null}){
 const l=ledger(world,worldId),authority=readBusinessAuthority(world,worldId,listingId,cityMs);
 if(!authority||authority.ownerId!==ownerId||!Array.isArray(roster)||!kindValid(kind))return null;
 const delegated=actingManagerId===citySofiaId&&listingId==="bank"&&["hire","fire","appoint_deputy"].includes(kind)&&
  readSofiaBankAppointment({world,worldId,roster,cityMs})?.id===actingManagerId;
 if(actingManagerId!==null&&!delegated||kind==="appoint_deputy"&&!delegated)return null;
 const decisionMaker=delegated?actingManagerId:ownerId;
 const old=staffState({world,worldId,listingId,roster,authority});
 if(kind==="remove")workerId=old.managerId;
 if(!key(workerId)||workerId===ownerId||delegated&&workerId===actingManagerId||
   roster.filter(p=>npc(p)&&actor(p)===workerId).length!==1)return null;
 const onTeam=Object.hasOwn(old.employees,workerId);
 if(kind==="appoint_deputy"&&(!onTeam||old.deputyId===workerId))return null;
 if((kind==="hire"&&onTeam)||(kind==="assign"&&old.managerId===workerId)||
   ((kind==="fire"||kind==="remove")&&!onTeam)||
   (!onTeam&&Object.keys(old.employees).length>=memberLimit)||!Number.isSafeInteger(old.sequence+1))return null;
 const e={...old,employees:{...old.employees},former:{...old.former},lastDecisionAt:cityMs,sequence:old.sequence+1};
 const person=roster.find(p=>actor(p)===workerId);
 if(kind==="assign"||kind==="hire"){
  if(!onTeam)e.employees[workerId]={since:cityMs,source:delegated?"sofia_bank_hire":decisionMaker===citySofiaId?"sofia_hire":"player_hire"};
  delete e.former[workerId];
  if(kind==="assign")e.managerId=workerId;
 }else if(kind==="fire"){
  delete e.employees[workerId];
  e.former[workerId]=cityMs;
  if(e.managerId===workerId)e.managerId=null;
  if(e.deputyId===workerId)e.deputyId=null;
 }else if(kind==="appoint_deputy")e.deputyId=workerId;
 else e.managerId=null;
 if(e.managerId!==old.managerId&&listingId==="bank")e.deputyId=null;
 const event={id:"staff-"+listingId+"-"+e.sequence,at:cityMs,kind,actorId:decisionMaker,workerId,
  listingId,workerName:String(person.name??"Житель").slice(0,80),reason};
 e.history=[...old.history,event].slice(-30);
 let next=put(world,l,listingId,e);
 // Old portfolio/character consumers can keep reading the Max-only manager
 // field. The independent workforce record follows the asset after a gift.
 if((kind==="assign"||kind==="remove"||e.managerId!==old.managerId)&&world.city_owned_businesses?.worldId===worldId&&world.city_owned_businesses.entries?.[listingId]?.transferredAt===undefined&&
    Object.hasOwn(world.city_owned_businesses.entries??{},listingId)){
  const titles=world.city_owned_businesses;
  next={...next,city_owned_businesses:{...titles,entries:{...titles.entries,[listingId]:{...titles.entries[listingId],managerId:e.managerId,appointedAt:cityMs}}}};
 }
 const senderId=decisionMaker===citySofiaId?citySofiaId:"max",listing=listed(listingId);
 const message=kind==="hire"?"Приглашаю в команду: "+listing.name+". Добавлены рабочие смены.":
  kind==="assign"?"Назначаю тебя управляющим: "+listing.name+".":
  kind==="fire"?"Ты больше не работаешь здесь: "+listing.name+".":kind==="appoint_deputy"?"Назначаю тебя своим заместителем в городском банке.":
  "Ты больше не управляешь заведением «"+listing.name+"», но остаёшься в команде.";
 next=appendCityText({world:next,worldId,roster,senderId,recipientId:workerId,text:message,eventKey:event.id,cityMs});
 return {world:next,event};
}
export function readStaffHistory({world,worldId,actorId,cityMs}){
 return Object.values(ledger(world,worldId).entries).flatMap(e=>(e.history??[]).filter(x=>x.actorId===actorId&&
  time(x.at)&&x.at<=cityMs&&listed(x.listingId)&&kindValid(x.kind))).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
}
export function readWorkerJobs({world,worldId,roster,person,cityMs}){
 const id=actor(person),jobs=[],released=[],existing=registeredEmployer(person),s=ledger(world,worldId);
 for(const listingId of Object.keys(businessMarket)){
  const business=listed(listingId),authority=readBusinessAuthority(world,worldId,listingId,cityMs);
  if(!business||!authority)continue;
  const e=staffState({world,worldId,listingId,roster,authority});
  const employee=Object.hasOwn(e.employees,id)?e.employees[id]:null;
  if(time(e.former[id])&&e.former[id]<=cityMs)released.push({id:listingId,locationId:business.locationId});
  if(authority.ownerId!==id&&employee?.since<=cityMs)jobs.push({id:listingId,name:business.name,
   locationId:business.locationId,since:employee.since,role:e.managerId===id?"manager":"employee",
   formerManager:bosses.has(person?.citySchedule?.profile_key)&&e.managerId!==id&&existing===listingId,
   primary:existing===listingId,...(listingId==="bank"&&e.deputyId===id?{bankDeputy:true}:{}),
   trial:["sofia_hire","sofia_bank_hire"].includes(employee.source)});
 }
 return {jobs,released};
}
const interests={
 "model-agency":/модел|фотограф|стилист|блогер|дизайнер|контент/iu,
 cafe:/бариста|официант|повар|администратор/iu,bar:/бармен|официант|администратор/iu,
 nightclub:/бармен|дидже|организатор|администратор/iu,bank:/банк|финанс|кассир|бухгалтер/iu,
 florist:/флорист|цветоч|дизайнер|продавец/iu,gym:/тренер|администратор/iu,hotel:/администратор|гостин|ресепшен/iu,
};
function fits(p,listingId){
 return registeredEmployer(p)===listingId||Boolean(interests[listingId]?.test(
  [p.staffOriginalProfession??p.profession,p.citySchedule?.schedule_activity].filter(Boolean).join(" ")));
}
function missedTrialDays({world,worldId,person,workerId,since,listingId,cityMs,realMs}){
 const journal=world?.living_world_execution?.journal;
 if(!Array.isArray(journal))return [];
 const observed=journal.filter(e=>e?.type==="arrive"&&e.worldId===worldId&&e.actorId===workerId&&time(e.cityMs)&&
  e.cityMs>=since&&e.cityMs<=cityMs&&time(Date.parse(e.recordedAt))&&Date.parse(e.recordedAt)<=realMs&&getCityLocation(e.locationId));
 const workerDays=new Set(observed.filter(e=>belongs(listingId,e.locationId)).map(e=>day(e.cityMs)));
 // Verified arrivals at other venues late in a scheduled trial shift only;
 // unknown position, a plan, or a stale snapshot never count as a no-show.
 const night=["stripclub","nightclub"].includes(listingId),from=night?23.5:18.5;
 return [...new Set(observed.filter(e=>{
  const d=new Date(e.cityMs),hour=d.getUTCHours()+d.getUTCMinutes()/60;
  return day(e.cityMs)>day(since)&&!workerDays.has(day(e.cityMs))&&!belongs(listingId,e.locationId)&&hour>=from&&hour<from+0.5&&
   getCityZoneRoutine(person,d)?.cityBusinessId===listingId;
 }).map(e=>day(e.cityMs)))];
}
const bankReviewHours=cityMs=>{
 const date=new Date(cityMs),dayOfWeek=date.getUTCDay(),hour=date.getUTCHours();
 return dayOfWeek>=1&&dayOfWeek<=5&&hour>=10&&hour<17;
};
function bankReviewDue(world,worldId,cityMs){
 const t=world?.city_owned_businesses?.worldId===worldId?world.city_owned_businesses.entries?.bank:null;
 const team=ledger(world,worldId).entries.bank;
 return t?.managerId===citySofiaId&&(!team||team.managerId===citySofiaId)&&time(t.appointedAt)&&
  day(t.appointedAt)<day(cityMs)&&bankReviewHours(cityMs)&&(!time(team?.lastBankReviewAt)||day(team.lastBankReviewAt)<day(cityMs));
}
function advanceBankStaffing({world,worldId,roster,cityMs,realMs}){
 if(!bankReviewDue(world,worldId,cityMs))return world;
 const appt=readSofiaBankAppointment({world,worldId,roster,cityMs});
 const authority=readBusinessAuthority(world,worldId,"bank",cityMs);
 if(!appt||!authority)return world;
 const e=staffState({world,worldId,listingId:"bank",roster,authority}),ctx={world,worldId,roster,cityMs,
  listingId:"bank",ownerId:authority.ownerId,actingManagerId:citySofiaId};
 const staff=Object.keys(e.employees).filter(id=>id!==citySofiaId&&roster.some(p=>npc(p)&&actor(p)===id));
 let decision=null;
 for(const id of staff){
  const employee=e.employees[id];
  if(employee.source!=="sofia_bank_hire"||cityMs-employee.since<3*DAY)continue;
  if(missedTrialDays({world,worldId,person:roster.find(p=>actor(p)===id),workerId:id,since:employee.since,listingId:"bank",cityMs,realMs}).length>=2){
   decision={kind:"fire",workerId:id,reason:"two_verified_missed_trial_shifts"};break;
  }
 }
 if(!decision&&(!e.deputyId||!staff.includes(e.deputyId))){
  const qualified=roster.filter(p=>staff.includes(actor(p))&&fits(p,"bank")).sort((a,b)=>
   Number(bosses.has(b.citySchedule?.profile_key))-Number(bosses.has(a.citySchedule?.profile_key))||actor(a).localeCompare(actor(b)))[0];
  if(qualified)decision={kind:"appoint_deputy",workerId:actor(qualified),reason:"bank_management_review"};
 }
 if(!decision&&staff.length<2){
  const candidate=roster.filter(p=>npc(p)&&![citySofiaId,authority.ownerId,...staff].includes(actor(p))&&
   !Object.hasOwn(e.former,actor(p))&&fits(p,"bank")).sort((a,b)=>actor(a).localeCompare(actor(b)))[0];
  if(candidate)decision={kind:"hire",workerId:actor(candidate),reason:"fills_bank_staff_vacancy"};
 }
 const next=(decision&&applyOwnedStaffDecision({...ctx,...decision})?.world)??world,l=ledger(next,worldId);
 return put(next,l,"bank",{...(l.entries.bank??e),lastBankReviewAt:cityMs});
}
export function sofiaStaffingDue({world,worldId,cityMs}){
 return time(cityMs)&&world?.city_clock?.paused!==true&&world?.city_clock?.manualPause!==true&&
  (bankReviewDue(world,worldId,cityMs)||Object.keys(businessMarket).some(listingId=>{
   const a=readBusinessAuthority(world,worldId,listingId,cityMs),e=ledger(world,worldId).entries[listingId];
   return a?.ownerId===citySofiaId&&cityMs-a.since>=DAY&&(!time(e?.lastDecisionAt)||cityMs-e.lastDecisionAt>=DAY)&&
    (!time(e?.lastReviewAt)||cityMs-e.lastReviewAt>=6*H);
  }));
}
export function advanceSofiaStaffing({world,worldId,roster,cityMs,realMs}){
 if(!sofiaStaffingDue({world,worldId,cityMs})||!roster?.some(c=>actor(c)===citySofiaId&&npc(c)))return world;
 const afterBank=advanceBankStaffing({world,worldId,roster,cityMs,realMs});
 if(afterBank!==world)return afterBank;
 for(const listingId of Object.keys(businessMarket)){
  const a=readBusinessAuthority(world,worldId,listingId,cityMs);
  if(a?.ownerId!==citySofiaId||cityMs-a.since<DAY)continue;
  const e=staffState({world,worldId,listingId,roster,authority:a});
  if(time(e.lastDecisionAt)&&cityMs-e.lastDecisionAt<DAY||time(e.lastReviewAt)&&cityMs-e.lastReviewAt<6*H)continue;
  const ctx={world,worldId,listingId,ownerId:citySofiaId,roster,cityMs};
  const team=Object.keys(e.employees).filter(id=>id!==citySofiaId&&roster.some(p=>npc(p)&&actor(p)===id));
  for(const id of team){
   if(e.employees[id].source!=="sofia_hire"||cityMs-e.employees[id].since<3*DAY)continue;
   if(missedTrialDays({world,worldId,person:roster.find(p=>actor(p)===id),workerId:id,since:e.employees[id].since,listingId,cityMs,realMs}).length>=2){
    return applyOwnedStaffDecision({...ctx,kind:"fire",workerId:id,reason:"two_verified_missed_trial_shifts"})?.world??world;
   }
  }
  if((!e.managerId||!team.includes(e.managerId))&&team.length){
   const workerId=team.find(id=>e.employees[id].source==="existing"||
     belongs(listingId,projectWorldLocation({world_state:world},id,new Date(realMs))?.locationId));
   if(workerId)return applyOwnedStaffDecision({...ctx,kind:"assign",workerId,reason:"fills_management_vacancy"})?.world??world;
  }
  if(team.length<(listingId==="model-agency"?2:1)){
   const candidate=roster.filter(p=>npc(p)&&actor(p)!==citySofiaId&&!team.includes(actor(p))&&
    !Object.hasOwn(e.former,actor(p))&&fits(p,listingId))
    .sort((a,b)=>Number(registeredEmployer(b)===listingId)-Number(registeredEmployer(a)===listingId)||actor(a).localeCompare(actor(b)))[0];
   if(candidate)return applyOwnedStaffDecision({...ctx,kind:"hire",workerId:actor(candidate),reason:"fills_team_vacancy"})?.world??world;
  }
  world=put(world,ledger(world,worldId),listingId,{...e,lastReviewAt:cityMs});
 }
 return world;
}

const employerName=(world,roster,id)=>id===world?.living_world_finance_player_id?"Макс":
  (roster.find(p=>actor(p)===id)?.name??(id===citySofiaId?"София":null));
export function readOwnEmployerFacts({world,worldId,roster=[],actorId,cityMs}){
 const person=roster.find(p=>actor(p)===actorId);
 if(!person||!npc(person))return [];
 const {jobs,released}=readWorkerJobs({world,worldId,roster,person,cityMs});
 return jobs.map(j=>({...j,owner:employerName(world,roster,readBusinessAuthority(world,worldId,j.id,cityMs)?.ownerId)}))
   .filter(j=>j.owner)
   .concat(released.map(j=>({...j,name:listed(j.id)?.name,role:"released",owner:null})),
    registeredEmployer(person)==="bank"&&isMunicipalBank(world,worldId)?
      [{id:"bank",name:cityBusinessListing("bank").name,role:bosses.has(person?.citySchedule?.profile_key)?"manager":"employee",owner:"Город"}]:[]);
}
export function formatOwnEmployerMemory(scope){
 const rows=readOwnEmployerFacts(scope);
 return rows.length?"МОЯ ПАМЯТЬ О РАБОТЕ (сведения о собственнике и должности, не отметка присутствия):\n"+rows.map(j=>
  j.role==="released"?"Я больше не работаю здесь: "+j.name+".":
    "Место работы: "+j.name+". Собственник и мой работодатель: "+j.owner+". "+
      (j.role==="manager"?"Я управляю заведением.":j.bankDeputy?"Я заместитель управляющей Софии.":"Я сотрудник, а не управляющий.")).join("\n"):"";
}
export const isEmployerQuestion=text=>/работодател|на кого.{0,20}работаешь|кто.{0,25}(?:владелец|владеет|купил|хозяин).{0,32}(?:зал|клуб|банк|кафе|тц|агентств)|ты знаешь.{0,18}(?:купил|владею).{0,35}(?:зал|клуб|банк|кафе|тц|агентств)/iu.test(String(text??""));
export function replyFromEmployerMemory(scope){
 if(!isEmployerQuestion(scope.question))return null;
 const q=String(scope.question).toLowerCase();
 const hint=/зал|фитнес/u.test(q)?"gym":/банк/u.test(q)?"bank":/агентств/u.test(q)?"model-agency":/кафе/u.test(q)?"cafe":/тц/u.test(q)?"mall":null;
 const rows=readOwnEmployerFacts(scope);
 const j=hint?rows.find(j=>j.id===hint):rows.find(j=>j.role!=="released")??rows[0];
 if(!j)return null;
 if(j.role==="released")return "Я больше не работаю здесь: "+j.name+".";
 const person=scope.roster.find(p=>actor(p)===scope.actorId);
 const rom=String(person?.name??"").trim().toLowerCase().startsWith("роман");
 return (j.owner==="Макс"?"Да, Макс, теперь ты мой работодатель.":"Мой работодатель сейчас — "+j.owner+".")+" "+
  (j.role==="manager"?"Я управляю заведением «"+j.name+"».":rom&&j.id==="gym"?"Я по-прежнему тренер в зале.":"Место работы не изменилось: «"+j.name+"».");
}

// Bank manager is a public office, not ownership or a visit. Only the
// authoritative, current roster appointment can disclose it.
export function readSofiaBankAppointment({world,worldId,roster=[],cityMs}){
 const title=world?.city_owned_businesses?.worldId===worldId?world.city_owned_businesses.entries?.bank:null;
 const team=readBusinessTeam({world,worldId,listingId:"bank",roster,cityMs});
 const sofia=roster.find(p=>actor(p)===citySofiaId&&npc(p));
 if(!sofia||!team||team.managerId!==citySofiaId||title?.managerId!==citySofiaId||
   !time(title.appointedAt)||title.appointedAt<title.since||title.appointedAt>cityMs)return null;
 return {id:citySofiaId,name:String(sofia.name||"София"),at:title.appointedAt,ownerId:team.ownerId};
}
export function readSofiaBankAppointmentNews(scope){
 const active=readSofiaBankAppointment(scope);
 const h=scope.world?.city_sofia_bank_handover;
 const ended=h&&h.worldId===scope.worldId&&time(h.at)&&h.at<=scope.cityMs&&
  time(h.originalAppointmentAt)&&h.originalAppointmentAt<=h.at;
 const job=active??(ended?{at:h.originalAppointmentAt}:null);
 if(!job)return [];
 return [
  {key:"bank-manager-"+job.at,at:job.at,title:"София назначена управляющей городским банком",
   text:"Назначение зафиксировано в реестре. София руководит работой банка; должность управляющей не передаёт ей право собственности. Ей предстоит оценить состояние банка и организовать работу команды.",
   topic:"municipal-bank-sale",publication:"Городская хроника",format:"Назначение"},
  ...(scope.cityMs>=job.at+H/2?[{key:"bank-manager-opinion-"+job.at,at:job.at+H/2,
   title:"Жена миллиардера — новая управляющая. Банк — очередная игрушка для знаменитой жены?",
   text:"Автор колонки задаётся вопросом, почему владелец доверил банк супруге и какие результаты будут у новой управляющей. Это мнение автора: само назначение ничего не доказывает ни о компетентности Софии, ни о будущем банка.",
   topic:"municipal-bank-debate",publication:"Городской взгляд",format:"Мнение"}]:[]),
  ...(ended?[{key:"bank-handover-"+h.at,at:h.at,title:"София передала управление городским банком",
   text:"София завершила работу в банке и сосредоточится на своём агентстве «Линия». Текущие дела переданы её заместителю. Собственник банка не меняется.",
   topic:"municipal-bank-sale",publication:"Городская хроника",format:"Назначение"}]:[]),
 ];
}
export function readPublicBusinessOwnership({world,worldId,roster=[],cityMs}){
 if(!world||!time(cityMs))return [];
 return Object.values(businessMarket).filter(b=>b.kind==="business_purchase").flatMap(b=>{
  const a=readBusinessAuthority(world,worldId,b.id,cityMs);
  // This is public registry information, not receipts or an employee list.
  const owner=a?employerName(world,roster,a.ownerId):b.id==="bank"&&isMunicipalBank(world,worldId)?"Город":b.preOwned&&
    world.city_owned_businesses?.entries?.[b.id]===undefined?"Макс":null;
  return owner?[{id:b.id,name:b.name,owner,since:a?.since??null}]:[];
 });
}
// Player-authorized common knowledge in this fictional world. Never include
// other residents' balances, individual receipts, or private interactions.
export function readPublicMaxWealth({world,worldId,realMs=Date.now()}={}){
 const playerId=world?.living_world_finance_player_id;
 if(!key(worldId)||!key(playerId)||!time(realMs))return null;
 const wallet=readEconomyAccounts(world.living_world_city_economy,worldId,realMs)?.find(a=>a.actorId===playerId);
 if(!wallet)return null;
 return {balance:wallet.balance,label:wallet.balance>=1_000_000_000_000?"триллионер":wallet.balance>=1_000_000_000?"миллиардер":wallet.balance>=1_000_000?"миллионер":null};
}
const formatCreditAmount=amount=>new Intl.NumberFormat("ru-RU").format(amount).replace(/\u00a0|\u202f/gu," ");
const maxWealthSentence=wealth=>(
 (wealth.label?"Макс — "+wealth.label+". ":"")+"Текущий подтверждённый баланс Макса: "+formatCreditAmount(wealth.balance)+" игровых кредитов. Это баланс, не оценка всех активов."
);
export function formatPublicMaxWealth(scope){
 const wealth=readPublicMaxWealth(scope);
 return wealth?maxWealthSentence(wealth)+" Это общий факт для жителей Новоленда; используй только по смыслу беседы. Не выдумывай чужие операции и не связывай богатство с чувствами или согласием.":"";
}
export function formatPublicBusinessOwnership(scope){
 const rows=readPublicBusinessOwnership(scope),bank=readSofiaBankAppointment(scope);
 const lines=rows.map(b=>b.name+" — "+b.owner+".");
 const wealth=formatPublicMaxWealth(scope);
 if(wealth)lines.push(wealth);
 if(bank)lines.push("София — действующая управляющая городским банком. Это публичное назначение, а не передача собственности и не подтверждение её местоположения.");
 return lines.length?"ПУБЛИЧНЫЕ СВЕДЕНИЯ О БИЗНЕСЕ (собственник и управляющий не одно и то же):\n"+lines.join("\n"):"";
}
const aliases=[["business-center",/бизнес[ -]?центр/u],["model-agency",/агентств|«лини/u],
 ["florist",/цветоч|флорист/u],["gym",/фитнес|тренаж[её]р|\bзал/u],["bank",/банк/u],
 ["nightclub",/ночн.{0,12}клуб/u],["stripclub",/стрип|сценическ.{0,10}шоу/u],
 ["foodcourt",/фуд[ -]?корт/u],["cinema",/кинотеатр/u],["mall",/торгов.{0,10}центр|тц/u],
 ["shops",/магазин/u],["hotel",/гостиниц|отел/u],["bar",/\bбар|баром|бару/u],["restaurant",/ресторан/u],["cafe",/кафе/u]];
// A title mentioned in dialogue is not a request for a registry lookup.
const isBankManagementQuestion=q=>{
 const direct=q.trim().replace(/ё/g,"е").replace(/\s+/gu," ")
  .replace(/^(?:(?:скажи|подскажи)(?:, пожалуйста)?[, :]\s*|а\s+)/u,"")
  .replace(/[?!. ]+$/u,"");
 return /^(?:кто (?:(?:теперь|сейчас) )?(?:(?:управляет|руководит) (?:городским )?банком|(?:управляющий|управляющая) (?:городским )?банком)|кто у (?:городского )?банка (?:сейчас )?управляющий|ты (?:(?:теперь|сейчас|все еще|по-прежнему|правда) )?(?:(?:управляешь|руководишь) (?:городским )?банком|управляющая (?:городским )?банком)|(?:управляющая (?:городским )?банком|(?:городским )?банком (?:управляешь|руководишь)) —?\s*ты|(?:софия|она) (?:(?:теперь|сейчас) )?(?:управляет (?:городским )?банком|управляющая (?:городским )?банком))$/u.test(direct);
};
const isMaxWealthQuestion=q=>{
 const direct=q.trim().replace(/ё/g,"е").replace(/\s+/gu," ").replace(/[?!. ]+$/u,"");
 if(/(?:^|\s)если\s/u.test(direct))return false;
 return /^(?:(?:ты (?:знаешь|помнишь)[, ]+|а |скажи[, ]+)?(?:что )?(?:макс|я) (?:очень |действительно |правда |реально )?(?:богат(?:ый)?|миллионер|миллиардер|триллионер)|(?:(?:ты (?:знаешь|помнишь)[, ]+|а |скажи[, ]+)?сколько (?:сейчас )?(?:у (?:макса|меня) (?:денег|кредитов)|(?:денег|кредитов) у (?:макса|меня)))|(?:какой (?:у (?:макса|меня) баланс|баланс у (?:макса|меня))))$/u.test(direct);
};
export function isPublicBusinessQuestion(text){
 const q=String(text??"").toLowerCase();
 return (/владел|владеет|принадлежит|в собственности|хозяин|хозяйк/u.test(q)||isBankManagementQuestion(q)||isMaxWealthQuestion(q))&&!/(?:^|\s)если\s/u.test(q);
}
export function replyFromPublicBusinessOwnership(scope){
 if(!isPublicBusinessQuestion(scope.question))return null;
 const q=String(scope.question).toLowerCase();
 if(isMaxWealthQuestion(q)){
  const wealth=readPublicMaxWealth(scope);
  if(!wealth)return null;
  return (wealth.label?"Ты "+wealth.label+", Макс. ":"Макс, ")+(wealth.label?"На":"на")+" твоём счёте "+formatCreditAmount(wealth.balance)+" кредитов.";
 }
 if(isBankManagementQuestion(q)){
  const job=readSofiaBankAppointment(scope);
  if(!job)return null;
  const owner=readPublicBusinessOwnership(scope).find(x=>x.id==="bank")?.owner;
  const own=scope.actorId===citySofiaId;
  return (own?"Да, я управляющая городским банком.":"Городским банком управляет София.")+(owner==="Макс"?(own?" А владелец — ты.":" Макс остаётся собственником."):"");
 }
 const listingId=aliases.find(([,rx])=>rx.test(q))?.[0]??(/(?:^|\s)зал(?:а|ом|е)?(?:[\s?.!,]|$)/u.test(q)?"gym":
    /(?:^|\s)бар(?:а|ом|е)?(?:[\s?.!,]|$)/u.test(q)?"bar":null);
 const b=readPublicBusinessOwnership(scope).find(x=>x.id===listingId);
 if(!b)return null;
 return b.owner==="Макс"?"«"+b.name+"» принадлежит тебе, Макс.":b.owner==="София"&&scope.actorId===citySofiaId?
  "Да, это моё заведение: «"+b.name+"».":"Сейчас собственник заведения «"+b.name+"» — "+b.owner+".";
}
export function readPublicBusinessTitleNews(scope){
 return readPublicBusinessOwnership(scope).filter(b=>b.since!==null&&b.id!=="model-agency"&&(b.id!=="bank"||scope.world?.city_owned_businesses?.entries?.bank?.recipientId)&&
  (b.id!=="business-center"||scope.world?.city_owned_businesses?.entries?.[b.id]?.recipientId)).map(b=>({
  key:"business-title-"+b.id+"-"+b.since,at:b.since,title:"Владелец: "+b.name,
  text:"В городском реестре собственником указан(а) "+b.owner+".",
 }));
}
