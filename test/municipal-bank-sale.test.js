import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {readCityText,sendCityText} from "../src/city-text-inbox.js";
import {readCityNews} from "../src/city-news.js";
import {advanceResidentSocialComments} from "../src/city-resident-comments.js";
import {readPublicBusinessOwnership,replyFromEmployerMemory,readBusinessTeam} from "../src/living-world/city-business-staff.js";
import {applyCommercePhoneAction,readCommercePhone} from "../src/living-world/commerce-phone.js";
import {advanceMunicipalBank,creditMunicipalBankSale,formatMunicipalBankContext,formatSofiaMunicipalConcern,initializeMunicipalBank,
 projectCityElectionRole,readMunicipalBankBudget,readMunicipalBankNews,replyFromMunicipalMemory} from "../src/living-world/municipal-bank-sale.js";

const DAY=86400000,H=3600000,epoch=Date.parse("2026-12-10T12:00Z");
const worldId="municipal-bank-test";
const mayor={id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров",age:50,citySchedule:{profile_key:"city-mayor"}};
const deputy={id:"71541ab9-e149-4337-bed8-5064c44d6fec",name:"Вера Ланская",age:41,citySchedule:{profile_key:"city-deputy-mayor"}};
const banker={id:"2ef3c5fc-e72f-4737-8fd1-9c398bf43d18",name:"Константин Мельников",age:45,citySchedule:{profile_key:"city-banker"}};
const npc={id:"56f61bdc-9d8b-4ff5-bbf9-38ba64b1cec0",name:"Алина",age:31};
const max={id:"max",name:"Макс",age:32};
const roster=[mayor,deputy,banker,npc,max];
const args=(world,cityMs=epoch,wid=worldId)=>({world,worldId:wid,cityMs,realMs:cityMs,confirmedLocationId:"homehall",roster,characters:roster});
const action=(world,action,payload,offset=0,wid=worldId,opts={})=>applyCommercePhoneAction({...args(world,epoch+offset,wid),
  request:{action,payload,revision:world.living_world_phone_revision??0},...opts});
const announced=(wid=worldId)=>initializeMunicipalBank(args({},epoch,wid));
const funded=(world,wid=worldId)=>action(world,"imba",{},1,wid).world;
const buy=(world,wid=worldId,offset=2,opts={})=>action(world,"buy_business",{listingId:"bank",price:95_000_000},offset,wid,opts);
const budget=(world,at=epoch+10000,wid=worldId)=>readMunicipalBankBudget(args(world,at,wid));
const wallet=(world,at=epoch+10000,wid=worldId)=>readCommercePhone(args(world,at,wid)).wallet;
test("until purchase the bank and its existing manager answer to the City, with no sale income",()=>{
 const w=announced();
 assert.equal(budget(w).seller,"Город");assert.equal(budget(w).available,18_000_000);
 assert.equal(budget(w).shortfall,27_000_000);assert.equal(budget(w).saleIncome,0);
 assert.equal(readPublicBusinessOwnership(args(w)).find(b=>b.id==="bank").owner,"Город");
 assert.match(replyFromEmployerMemory({...args(w),actorId:banker.id,question:"Кто твой работодатель?"}),/Город/);
 assert.equal(buy(w).ok,false);
 assert.equal(creditMunicipalBankSale({world:w,before:w,worldId,roster,playerId:"max",cityMs:epoch,receipt:{amount:95000000}}),null);
 assert.deepEqual(readMunicipalBankNews(args(w)).map(x=>x.key),["municipal-bank-announcement"]);
});
test("one explicit purchase debits Max and credits the same full amount to the municipality",()=>{
 const w=funded(announced());
 const priced=buy(w,worldId,2,{confirmedLocationId:"restaurant"});
 assert.equal(priced.reason,"business_home_only");assert.strictEqual(priced.world,w);
 const result=buy(w);
 assert.ok(result.ok);
 const after=result.world;
 assert.equal(wallet(w).balance-wallet(after).balance,95_000_000);
 assert.equal(budget(after).available-budget(w).available,95_000_000);
 assert.equal(budget(after).shortfall,0);
 assert.equal(budget(after).saleIncome,95_000_000);
 assert.equal(budget(after).forecast.support,47);
 assert.equal(readBusinessTeam({...args(after,epoch+3),listingId:"bank"}).managerId,banker.id);
 assert.equal(readPublicBusinessOwnership(args(after,epoch+3)).find(b=>b.id==="bank").owner,"Макс");
 assert.equal(buy(after,worldId,3).reason,"business_owned");
 const gifted=action(after,"business_role",{listingId:"bank",kind:"gift",recipientId:npc.id},3);
 assert.ok(gifted.ok);assert.equal(budget(gifted.world).saleIncome,95_000_000);
 assert.equal(readPublicBusinessOwnership(args(gifted.world,epoch+5)).find(b=>b.id==="bank").owner,"Алина");
});
test("fictional debate marks accusations as opinion and can generate distinct resident criticism",()=>{
 const w=buy(funded(announced())).world;
 const scope=args(w,epoch+5*H);
 const news=readCityNews({...scope,id:(...bits)=>createHash("sha256").update(bits.join(":")).digest("hex").slice(0,32),liked:new Set()}).posts;
 const debate=news.find(x=>x.discussionTopic==="municipal-bank-debate");
 assert.match(debate.title,/продаёт город миллиардеру/);assert.match(debate.text,/не установленный факт/);
 assert.doesNotMatch(formatMunicipalBankContext(scope),/Макс получил власть/);
 const counted=advanceResidentSocialComments({...scope,newsPosts:news.filter(x=>x.discussionTopic==="municipal-bank-debate")});
 assert.ok(counted.items.some(x=>x.postId===debate.id));
 assert.equal(Object.hasOwn(budget(w),"aura"),false);
});
test("press and challengers renew public pressure but old rumours fade without erasing Sofia's memory",()=>{
 const sold=buy(funded(announced())).world;
 const t1=epoch+2*H,t2=epoch+2*DAY,t3=epoch+70*DAY;
 const a=budget(sold,t1),b=budget(sold,t2),c=budget(sold,t3);
 assert.ok(b.mood.pressure>a.mood.pressure);
 assert.equal(c.mood.pressure,0);
 assert.ok(readMunicipalBankNews(args(sold,t2)).some(p=>p.title.includes("Вера Ланская")));
 const q={...args(sold,t3),actorId:citySofiaId,question:"Помнишь продажу городского банка?"};
 assert.match(replyFromMunicipalMemory(q),/обсуждение стихло.*догадками/u);
 assert.match(replyFromMunicipalMemory({...q,world:announced()}),/банк пока не куплен/);
 assert.equal(replyFromMunicipalMemory({...q,actorId:npc.id}),null);
});
test("Sofia worries as Max's wife, writes once in private, and does not displace a pending turn",()=>{
 const sold=buy(funded(announced())).world;
 const after=epoch+2*H,people=[...roster,{id:citySofiaId,name:"София",age:28}];
 const scope=world=>({...args(world,after),roster:people});
 const before=advanceMunicipalBank(scope(announced()));
 assert.equal(before.city_text_inbox,undefined);
 const withNote=advanceMunicipalBank(scope(sold));
 const thread=readCityText(scope(withNote)).threads[0];
 assert.equal(thread.id,citySofiaId);
 assert.match(thread.messages[0].text,/Меня тревожит.*Ты как/u);
 assert.equal(advanceMunicipalBank(scope(withNote)),withNote);
 assert.doesNotMatch(formatMunicipalBankContext(scope(withNote)),/меня задело/u);
 assert.match(formatSofiaMunicipalConcern({...scope(withNote),actorId:citySofiaId}),/моего мужа/);
 assert.equal(formatSofiaMunicipalConcern({...scope(withNote),actorId:npc.id}),"");
 const pending=sendCityText({...scope(sold),payload:{recipient:citySofiaId,message:"У тебя есть минутка?",
  nonce:"64a0c240-2860-48f4-96df-4fac04683832"},reply:false}).world;
 const remembered=advanceMunicipalBank(scope(pending));
 assert.equal(remembered.city_municipal_bank.wifeConcern.sharedAt,null);
 assert.equal(readCityText(scope(remembered)).threads[0].messages.length,1);
});
test("next scheduled election can retain or replace the mayor; pause and sale timing are respected",()=>{
 let won=0,lost=0,worse=0;
 for(let i=0;i<36;i++){
  const id="election-test-"+i,world=funded(announced(id),id),sold=buy(world,id).world;
  const voteAt=budget(world,epoch+10,id).electionAt;
  const muted={...sold,city_clock:{paused:true}};
  assert.strictEqual(advanceMunicipalBank(args(muted,voteAt,id)),muted);
  assert.strictEqual(advanceMunicipalBank(args(sold,voteAt-1,id)),sold);
  const none=advanceMunicipalBank(args(world,voteAt,id)),done=advanceMunicipalBank(args(sold,voteAt,id));
  const result=done.city_municipal_bank.result;
  if(result.incumbentRetained)won++;else lost++;
  if(none.city_municipal_bank.result.incumbentRetained&&!result.incumbentRetained)worse++;
  assert.equal(result.at,voteAt);assert.strictEqual(advanceMunicipalBank(args(done,voteAt+DAY,id)),done);
  assert.equal(projectCityElectionRole(mayor,done.city_municipal_bank,voteAt).citySchedule.profile_key,result.incumbentRetained?"city-mayor":"city-former-mayor");
  assert.equal(projectCityElectionRole(deputy,done.city_municipal_bank,voteAt).citySchedule.profile_key,result.incumbentRetained?"city-deputy-mayor":"city-mayor");
  assert.equal(budget(done,voteAt,id).available,113_000_000);
 }
 assert.ok(won&&lost&&worse);
 const late=funded(announced());
 const election=budget(late).electionAt;
 const soldLate=buy(late,worldId,election-epoch+H).world;
 const baseline=advanceMunicipalBank(args(late,election+H)).city_municipal_bank.result;
 assert.deepEqual(advanceMunicipalBank(args(soldLate,election+H)).city_municipal_bank.result,baseline);
});
