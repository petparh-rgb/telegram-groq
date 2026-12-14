import test from "node:test";
import assert from "node:assert/strict";
import {advanceMunicipalBank,municipalBankDue,readMunicipalBankNews,formatMunicipalBankContext,readMunicipalBankBudget} from "../src/living-world/municipal-bank-sale.js";
const day=86_400_000,worldId="fictional-city",electionAt=40*day;
const npc=(n,name,profile_key)=>({id:"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),name,age:40,citySchedule:{profile_key}});
const mayor=npc(1,"Мэр Тестовый","city-mayor"),rival=npc(2,"Кандидат Тестовый","city-candidate");
const police=npc(3,"Сотрудник Тестовый","city-police-officer"),prosecutor=npc(4,"Прокурор Тестовый","city-prosecutor");
const eligible=npc(5,"Герой Уже Есть","city-banker"),minor={...npc(6,"Неподходящий","city-banker"),age:15};
const roster=[mayor,rival,police,prosecutor,eligible,minor];
const start={city_municipal_bank:{version:1,worldId,announcedAt:day,rolloutAt:day,electionAt,
 incumbent:mayor,challenger:rival,sale:null,result:{at:electionAt,winnerId:mayor.id,winnerName:mayor.name,
 incumbentRetained:true,incumbentPercent:60,tally:{ballots:10,eligible:20,turnout:50,incumbentVotes:6,challengerVotes:4}}}};
const scope=(world,d,extra={})=>({world,worldId,cityMs:electionAt+d*day,roster,...extra});
const tick=(world,d,extra)=>advanceMunicipalBank(scope(world,d,extra));
const items=(world,d)=>readMunicipalBankNews(scope(world,d)).filter(x=>x.topic==="municipal-inquiry");
test("a skipped calendar cannot skip evidence stages; identity surfaces only in the official disclosure",()=>{
 assert.equal(tick(start,0),start);
 const filed=tick(start,20);
 assert.equal(filed.city_municipal_bank.inquiry.phase,"filed");
 assert.equal(tick(filed,20),filed);
 const matched=tick(filed,22);
 assert.equal(matched.city_municipal_bank.inquiry.phase,"corroborated");
 assert.equal(tick(matched,24),matched);
 for(const [w,d] of [[filed,20],[matched,22]]) {
  assert.doesNotMatch(JSON.stringify(w.city_municipal_bank.inquiry),/Герой Уже Есть|finding/u);
  assert.doesNotMatch(JSON.stringify(items(w,d)),/Герой Уже Есть|избегал прямого противостояния/u);
  assert.doesNotMatch(formatMunicipalBankContext(scope(w,d)),/Герой Уже Есть/u);
 }
 const done=tick(matched,25);
 assert.equal(done.city_municipal_bank.inquiry.finding.id,eligible.id);
 assert.equal(items(done,25).length,3);
 assert.doesNotMatch(JSON.stringify(items(done,24)),/Герой Уже Есть/u);
 assert.match(items(done,25).at(-1).text,/Герой Уже Есть.*избегал прямого противостояния.*не приговор/u);
 assert.equal(tick(done,100),done);
 assert.doesNotMatch(JSON.stringify(readMunicipalBankBudget(scope(done,25))),/Герой Уже Есть|finding/u);
});
test("no election evidence, no investigators, and paused clocks cannot reveal a name",()=>{
 const noTally={...start,city_municipal_bank:{...start.city_municipal_bank,result:{...start.city_municipal_bank.result,tally:null}}};
 assert.equal(municipalBankDue(scope(noTally,80)),false);
 assert.equal(tick(start,20,{roster:roster.filter(p=>p!==prosecutor)}),start);
 const paused={...start,city_clock:{paused:true}};
 assert.equal(tick(paused,20),paused);
 const matched=tick(tick(start,1),3);
 assert.equal(tick(matched,6,{roster:roster.filter(p=>p!==eligible)}),matched);
 assert.deepEqual(readMunicipalBankNews(scope(matched,80,{worldId:"wrong"})),[]);
});
