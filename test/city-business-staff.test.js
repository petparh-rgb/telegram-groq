import test from "node:test";
import assert from "node:assert/strict";
import {getCityLocation,validateCityMove} from "../src/city-navigation.js";
import {getCityZoneRoutine} from "../src/city-routines.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {cityBusinessListing} from "../src/living-world/business-market-catalog.js";
import {applyCommercePhoneAction,readCommercePhone,parseCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {advanceSofiaStaffing,applyOwnedStaffDecision,formatOwnEmployerMemory,readBusinessTeam,readOwnEmployerFacts,
  readStaffHistory,readWorkerJobs,replyFromEmployerMemory,replyFromPublicBusinessOwnership,readPublicBusinessTitleNews,readSofiaBankAppointment,readSofiaBankAppointmentNews,formatPublicBusinessOwnership,registeredEmployer} from "../src/living-world/city-business-staff.js";

const H=3600000,DAY=24*H,t=Date.parse("2026-12-10T12:00Z");
const worldId="business-staff-test";
const banker={id:"5641a8b7-afaf-4f90-bd03-6c8c20e96547",name:"Константин Мельников",age:45,citySchedule:{profile_key:"city-banker"}};
const rom={id:"b8b7189f-29d0-4f06-8a43-d91912128f5f",name:"Роман",age:30,profession:"Фитнес-тренер",
 citySchedule:{schedule_location:"gymweights",schedule_activity:"Проводит фитнес-тренировки"}};
const photographer={id:"c533c72b-3160-4ad0-92e1-12dafa1cde22",name:"Фотограф",age:28,profession:"Фотограф"};
const residents=[{id:"max",name:"Макс",age:32},{id:citySofiaId,name:"София",age:30},banker,rom,photographer];
const scope=(world,cityMs=t)=>({world,worldId,characters:residents,roster:residents,cityMs,realMs:cityMs,confirmedLocationId:"homehall"});
const act=(world,action,payload,offset=0,extra={})=>applyCommercePhoneAction({...scope(world,t+offset),
  request:{action,payload,revision:world.living_world_phone_revision??0},...extra});
const start=()=>act({},"imba",{}).world;
const buy=(world,listingId,offset=1,extra={})=>act(world,"buy_business",{listingId,price:cityBusinessListing(listingId).price},offset,extra);
const funds=(world,ms)=>readCommercePhone(scope(world,ms)).wallet.balance;
const view=(world,id,ms=t+10000)=>readCommercePhone(scope(world,ms)).businesses.find(b=>b.id===id);
const team=(world,listingId,cityMs=t+1000,roster=residents)=>readBusinessTeam({world,worldId,listingId,cityMs,roster});
test("bank keeps the actual incumbent, owner may remove, replace, hire and fire without extra debit",()=>{
 const funded=start();
 const sale=buy(funded,"bank");
 assert.ok(sale.ok);
 assert.equal(team(sale.world,"bank").managerId,banker.id);
 const unseat=act(sale.world,"business_role",{listingId:"bank",kind:"remove"},2);
 assert.equal(team(unseat.world,"bank").managerId,null);
 assert.ok(team(unseat.world,"bank").employees.some(e=>e.id===banker.id));
 const dismiss=act(unseat.world,"business_staff",{listingId:"bank",kind:"fire",recipientId:banker.id},3);
 assert.ok(dismiss.ok);
 assert.equal(team(dismiss.world,"bank").employees.some(e=>e.id===banker.id),false);
 assert.equal(readWorkerJobs({...scope(dismiss.world,t+5000),person:banker}).released[0].id,"bank");
 const restaff=act(dismiss.world,"business_role",{listingId:"bank",kind:"assign",recipientId:rom.id},4);
 assert.ok(restaff.ok);assert.equal(view(restaff.world,"bank").owned.managerId,rom.id);
 const hire=act(restaff.world,"business_staff",{listingId:"bank",kind:"hire",recipientId:photographer.id},5);
 assert.ok(hire.ok);
 assert.equal(funds(hire.world,t+5000),funds(sale.world,t+5000));
 assert.equal(act(hire.world,"business_staff",{listingId:"bank",kind:"hire",recipientId:photographer.id},6).ok,false);
 assert.equal(applyOwnedStaffDecision({...scope(hire.world,t+9000),listingId:"bank",kind:"fire",workerId:rom.id,ownerId:citySofiaId}),null);
});
test("Roman's actual registered fitness shift persists and his employer memory follows ownership",()=>{
 assert.equal(registeredEmployer(rom),"gym");
 const paid=buy(start(),"gym").world;
 assert.ok(team(paid,"gym").employees.some(p=>p.id===rom.id&&p.role==="employee"));
 const first={...scope(paid,t+3000),actorId:rom.id};
 assert.match(formatOwnEmployerMemory(first),/Собственник и мой работодатель: Макс/);
 assert.match(replyFromEmployerMemory({...first,question:"Ты знаешь, что я твой работодатель?"}),/по-прежнему тренер/);
 const gifted=act(paid,"business_role",{listingId:"gym",kind:"gift",recipientId:citySofiaId},2);
 assert.ok(gifted.ok);
 assert.match(formatOwnEmployerMemory({...first,world:gifted.world}),/работодатель: София/);
 assert.equal(replyFromEmployerMemory({...first,actorId:photographer.id,question:"Кто теперь хозяин зала?"}),null);
 const outside={...first,world:gifted.world,actorId:photographer.id,question:"Кому принадлежит фитнес-клуб?"};
 assert.match(replyFromPublicBusinessOwnership(outside),/София/);
 const news=readPublicBusinessTitleNews(outside).find(p=>p.title.includes("Фитнес"));
 assert.match(news.text,/София/);
 assert.doesNotMatch(news.text,/кредит|подар|прибыл/u);
});
test("home-only business actions, anonymous floristry and the founder's business centre",()=>{
 const state=start(),office="businesscenteroffice";
 const out=buy(state,"florist",1,{confirmedLocationId:"center"});
 assert.equal(out.reason,"business_home_only");
 assert.strictEqual(out.world,state);
 assert.equal(parseCommercePhoneAction({action:"transfer",revision:1,payload:{recipientId:"rom",amount:1},
  storyId:"64a0c240-2860-48f4-96df-4fac04683832"}),null);
 assert.ok(buy(state,"florist",1).ok);
 assert.equal(view(state,"florist").locationId,null);
 const center=view(state,"business-center");
 assert.ok(center.owned);assert.equal(center.available,false);
 assert.ok(getCityLocation("businesscenter"));assert.ok(validateCityMove("office","businesscenter"));assert.ok(validateCityMove("businesscenter",office));
 assert.equal(cityResidentAddresses(worldId,{id:"max"}).work.locationId,office);
 const first=act(state,"business_staff",{listingId:"business-center",kind:"hire",recipientId:photographer.id},1);
 assert.ok(first.ok);assert.equal(view(first.world,"business-center").team.employees[0].id,photographer.id);
 assert.equal(funds(first.world,t+1000),funds(state,t+1000));
});
test("Sofia hires with qualifications, can appoint on observed work, and can dismiss after two evidenced missed shifts",()=>{
 let w={city_sofia_career:{worldId,version:1,agency:{ownerId:citySofiaId,openedAt:t,receiptId:"a".repeat(32)}}};
 const at=(world,ms,roster=residents)=>({world,worldId,roster,cityMs:ms,realMs:ms});
 const initial=advanceSofiaStaffing(at(w,t+DAY+H));
 assert.match(readStaffHistory({...at(initial,t+2*DAY),actorId:citySofiaId})[0].kind,/hire/);
 assert.deepEqual(team(initial,"model-agency",t+2*DAY).employees.map(e=>e.id),[photographer.id]);
 const withJobs=world=>residents.map(p=>p.id===photographer.id?{...p,cityBusinesses:readWorkerJobs({
  ...at(world,t+3*DAY),person:p}).jobs}:p);
 const observedAt=new Date(t+2*DAY+2*H).toISOString();
 w={...initial,per_character:{[photographer.id]:{public_location_id:"modelagencystudio",public_location_at:observedAt}}};
 const promoted=advanceSofiaStaffing(at(w,t+2*DAY+2*H,withJobs(w)));
 assert.equal(team(promoted,"model-agency",t+3*DAY).managerId,photographer.id);
 const missing=advanceSofiaStaffing(at(promoted,t+5*DAY,withJobs(promoted)));
 assert.equal(team(missing,"model-agency",t+5*DAY).managerId,photographer.id,"unknown attendance is not evidence to fire");
 // Two confirmed arrivals at incompatible venues well into actual trial shifts.
 const enter=(d,i)=>({id:"lw-"+i,worldId,actorId:photographer.id,type:"arrive",locationId:"cafe",
   cityMs:d,recordedAt:new Date(d).toISOString()});
 const t1=t+3*DAY+6.6*H,t2=t+4*DAY+6.6*H;
 const absent={...promoted,living_world_execution:{journal:[enter(t1,1),enter(t2,2)]},per_character:{}};
 assert.equal(getCityZoneRoutine(withJobs(absent).at(-1),new Date(t1)).cityBusinessId,"model-agency");
 const dismissed=advanceSofiaStaffing(at(absent,t+5*DAY,withJobs(absent)));
 assert.equal(team(dismissed,"model-agency",t+5*DAY).employees.length,0);
 assert.equal(readStaffHistory({...at(dismissed,t+5*DAY),actorId:citySofiaId}).at(-1).reason,"two_verified_missed_trial_shifts");
});

test("Sofia's verified appointment is public and the bank is her primary weekday job",()=>{
 const sold=buy(start(),"bank").world;
 const appointed=act(sold,"business_role",{listingId:"bank",kind:"assign",recipientId:citySofiaId},2).world;
 const at=t+2;
 const context=scope(appointed,at);
 assert.equal(readSofiaBankAppointment(context)?.id,citySofiaId);
 assert.equal(readSofiaBankAppointment(scope(appointed,at-1)),null);
 const [report]=readSofiaBankAppointmentNews(context);
 assert.match(report.title,/София назначена/);
 assert.equal(report.publication,"Городская хроника");
 const [fact,column]=readSofiaBankAppointmentNews(scope(appointed,at+H/2));
 assert.equal(fact.format,"Назначение");
 assert.equal(column.format,"Мнение");
 assert.match(column.title,/очередная игрушка/);
 assert.match(formatPublicBusinessOwnership(context),/София — действующая управляющая/);
 assert.match(replyFromPublicBusinessOwnership({...context,question:"Кто управляет банком?"}),/управляет София/);
 const askSofia=question=>replyFromPublicBusinessOwnership({...context,actorId:citySofiaId,question});
 assert.match(askSofia("Ты теперь управляющая городским банком?"),/владелец — ты/);
 assert.match(askSofia("Подскажи, пожалуйста, кто сейчас управляет банком?"),/я управляющая/);
 for(const line of [
  "Я уверен, что управляющая банком не должна одна заниматься кадрами. Поэтому я назначил Артёма.",
  "Я решил, что управляющей банком пора отдохнуть. Поэтому перенёс встречу.",
  "Ты управляешь банком, но почему тебя удивило назначение Артёма?",
  "Я ценю, как ты управляешь банком.",
  "Ты правда думаешь, что я назначил Артёма из-за того, что ты управляющая банком?",
 ]) assert.equal(askSofia(line),null,line);
 const [sofia]=residents.filter(p=>p.id===citySofiaId);
 const jobs=readWorkerJobs({...context,person:sofia}).jobs;
 const resident={...sofia,cityBusinesses:jobs,citySchedule:{schedule_days:[1,2,3,4,5],schedule_start:10,schedule_end:12,schedule_location:"gymweights",schedule_activity:"Тренируется"}};
 for(const date of ["2026-12-11T10:00Z","2026-12-11T12:00Z","2026-12-11T16:59Z"]){
  const plan=getCityZoneRoutine(resident,new Date(date));
  assert.equal(plan.locationId,"bank");
  assert.equal(plan.businessRole,"manager");
 }
 for(const date of ["2026-12-10T12:01Z","2026-12-11T09:59Z","2026-12-11T17:00Z","2026-12-12T10:00Z"])
  assert.notEqual(getCityZoneRoutine(resident,new Date(date))?.cityBusinessId,"bank");
 const removed=act(appointed,"business_role",{listingId:"bank",kind:"remove"},3).world;
 assert.equal(readSofiaBankAppointment(scope(removed,at+H)),null);
});
test("Sofia can autonomously appoint a bank deputy and make scoped staffing changes without gaining ownership",()=>{
 const sold=buy(start(),"bank").world;
 const appointed=act(sold,"business_role",{listingId:"bank",kind:"assign",recipientId:citySofiaId},2).world;
 const finance={id:"fin",name:"Тестовый аудитор",age:39,profession:"Банковский аудитор"};
 const otherRoster=[...residents,finance];
 const cityMs=Date.parse("2026-12-11T11:00Z");
 const opts={world:appointed,worldId,roster:otherRoster,cityMs,realMs:cityMs};
 assert.equal(advanceSofiaStaffing({...opts,world:{...appointed,city_clock:{paused:true}}}).city_business_staff.entries.bank.deputyId,null);
 const after=advanceSofiaStaffing(opts), bank=after.city_business_staff.entries.bank;
 assert.equal(bank.deputyId,banker.id);
 assert.equal(bank.managerId,citySofiaId);
 assert.equal(bank.history.at(-1).actorId,citySofiaId);
 assert.equal(bank.history.at(-1).kind,"appoint_deputy");
 assert.deepEqual(after.city_owned_businesses,appointed.city_owned_businesses);
 assert.equal(advanceSofiaStaffing({...opts,world:after}),after);
 const ownerId=appointed.city_owned_businesses.ownerId;
 const cmd={...opts,world:after,listingId:"bank",ownerId,actingManagerId:citySofiaId};
 const hired=applyOwnedStaffDecision({...cmd,kind:"hire",workerId:finance.id});
 assert.ok(hired);
 assert.equal(hired.event.actorId,citySofiaId);
 const dismissed=applyOwnedStaffDecision({...cmd,world:hired.world,kind:"fire",workerId:finance.id});
 assert.ok(dismissed);
 assert.deepEqual(dismissed.world.city_owned_businesses,appointed.city_owned_businesses);
 assert.equal(applyOwnedStaffDecision({...cmd,kind:"fire",workerId:citySofiaId}),null);
 assert.equal(applyOwnedStaffDecision({...cmd,kind:"assign",workerId:banker.id}),null);
 assert.equal(applyOwnedStaffDecision({...cmd,listingId:"gym",kind:"hire",workerId:finance.id}),null);
 const removed=act(appointed,"business_role",{listingId:"bank",kind:"remove"},3).world;
 assert.equal(applyOwnedStaffDecision({...cmd,world:removed,kind:"hire",workerId:finance.id}),null);
});
