import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {advanceSofiaSpouseReaction,isSofiaBankRefusal,recordSofiaBankRefusal,sofiaBankFirstAsk} from "../src/living-world/sofia-spouse-reactions.js";
import {readCitySocial} from "../src/city-social.js";
import test from "node:test";
import assert from "node:assert/strict";
import {createCityClock} from "../src/city-clock.js";
import {advanceMunicipalBank,initializeMunicipalBank,readMunicipalBankNews,readMunicipalBankBudget} from "../src/living-world/municipal-bank-sale.js";
import {bankPurchaseStoryBlock,isBankConsultationQuestion,publishBankPublicResponse,readBankPublicResponse,recordBankConsultation} from "../src/living-world/bank-story-rollout.js";
import {advanceResidentSocialComments,readResidentSocialComments} from "../src/city-resident-comments.js";
const DAY=86400000,H=3600000,at=20000*DAY,worldId="bank-story-rollout";
const mayor={id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров",age:50,profession:"Мэр города",citySchedule:{profile_key:"city-mayor"}};
const granov={id:"0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d",name:"Виктор Гранов",age:48};
const roster=[mayor,granov];
const args=(world,cityMs)=>({world,worldId,cityMs,roster});
const before=initializeMunicipalBank(args({city_clock:createCityClock(at,at)},at-5*DAY));
const world=advanceMunicipalBank(args(before,at));
const news=t=>readMunicipalBankNews(args(world,t));
test("only the deficit first, followed by listing, disclosed rescue, then Granov's allegation",()=>{
 assert.equal(world.city_municipal_bank.electionAt,before.city_municipal_bank.electionAt);
 assert.deepEqual(news(at).map(x=>x.key),["municipal-budget-gap"]);
 assert.equal(readMunicipalBankBudget(args(world,at)).bailout,undefined);
 assert.ok(!news(at+DAY-1).some(x=>x.key==="municipal-bank-announcement"));
 assert.ok(news(at+DAY).some(x=>x.key==="municipal-bank-announcement"));
 assert.ok(!news(at+DAY).some(x=>x.key==="municipal-bank-bailout"));
 assert.match(news(at+2*DAY).find(x=>x.key==="municipal-bank-bailout").text,/Неэффективное управление.*грань банкротства/u);
 assert.ok(!news(at+2*DAY).some(x=>x.key==="municipal-bank-opposition"));
 assert.ok(news(at+3*DAY).some(x=>x.key==="municipal-bank-opposition"));
 assert.ok(!news(at+4*DAY).some(x=>x.key==="municipal-bank-sale"));
 assert.equal(advanceMunicipalBank(args(world,at+H)).city_municipal_bank.rolloutAt,at);
});
test("formal purchase requires the reveal and a persisted Sofia scene reply",()=>{
 const scene={storyId:"00000000-0000-4000-8000-000000000001",turnId:"40",replyId:"41"};
 assert.equal(isBankConsultationQuestion("София, как думаешь, стоит ли покупать банк?"),true);
 assert.equal(bankPurchaseStoryBlock(args(world,at+DAY)),"bank_sale_not_yet_open");
 assert.equal(recordBankConsultation({...args(world,at+DAY),...scene}),world);
 assert.equal(bankPurchaseStoryBlock(args(world,at+2*DAY)),"bank_talk_to_sofia");
 assert.equal(recordBankConsultation({...args(world,at+2*DAY),...scene,replyId:""}),world);
 const discussed=recordBankConsultation({...args(world,at+2*DAY),...scene});
 assert.equal(bankPurchaseStoryBlock(args(discussed,at+2*DAY)),null);
 assert.ok(!readMunicipalBankNews(args(discussed,at+2*DAY)).some(x=>x.key==="municipal-bank-sale"));
});
test("the sitting mayor cannot start or reply in news comments; stored old remarks are not shown",()=>{
 const post={id:"a".repeat(32),title:"Продажа банка",text:"Город выставил банк.",discussionTopic:"municipal-bank-plan",at:at};
 const existing={city_social_resident_comments:{version:1,worldId,items:[
  {id:"b".repeat(32),postId:post.id,mode:"news",actorId:mayor.id,text:"Старая реплика",at:at+H}]}};
 const opts={worldId,roster,mode:"news",cityMs:at+5*H};
 assert.deepEqual(readResidentSocialComments([post],{...opts,world:existing}),[post]);
 const rows=advanceResidentSocialComments({...opts,world:{},newsPosts:[post]});
 assert.ok(rows?.items?.length>0);
 assert.ok(rows.items.every(x=>x.actorId!==mayor.id));
});

test("Novolend outlets are accessible separately and the official purchase condition follows the reveal",()=>{
 const cityMs=at+2*DAY+2*H;
 const feed=readCitySocial({world,worldId,roster,realMs:cityMs,cityMs,news:true});
 assert.ok(feed.outlets.some(x=>x.name==="Городской вестник"));
 assert.ok(feed.outlets.some(x=>x.name==="Городской взгляд"));
 assert.ok(feed.outlets.some(x=>x.name==="Вечерняя волна"));
 const disclosure=feed.posts.find(x=>x.title==="Стало известно, почему город продаёт банк");
 assert.equal(disclosure.publication,"Городской вестник");
 assert.match(disclosure.text,/руководство банка, а не мэр/u);
 const terms=feed.posts.find(x=>x.title==="Мэрия раскрыла условие продажи банка");
 assert.equal(terms.publication,"Пресс-служба мэрии");
 assert.match(terms.text,/сверх цены покупки/u);
 assert.ok(!feed.posts.some(x=>x.publication==="Вечерняя волна"));
 const personal=readCitySocial({world,worldId,roster,realMs:cityMs,cityMs});
 assert.ok(!personal.posts.some(x=>x.id===terms.id));
});

test("public silence gradually intensifies the campaign; an approved statement can interrupt it",()=>{
 const rumor=at+3*DAY,t=rumor+2*DAY;
 assert.equal(readBankPublicResponse(args(world,rumor-1)),null);
 assert.ok(!news(t-1).some(x=>x.key==="municipal-bank-silence"));
 assert.ok(news(t).some(x=>x.key==="municipal-bank-silence"));
 const r=readBankPublicResponse(args(world,t));
 assert.ok(r.heat>0);
 assert.ok(readBankPublicResponse(args(world,t+2*DAY)).heat>r.heat);
 assert.equal(publishBankPublicResponse({...args(world,t),kind:"purchased"}),null);
 const said=publishBankPublicResponse({...args(world,t+1),kind:"pending"});
 assert.ok(said);
 assert.equal(publishBankPublicResponse({...args(said,t+2),kind:"pending"}),null);
 assert.ok(readMunicipalBankNews(args(said,t+2)).find(x=>x.key==="municipal-bank-max-statement"));
 assert.equal(readBankPublicResponse(args(said,t+3*DAY+1)).heat,0);
 const early=publishBankPublicResponse({...args(world,rumor+1),kind:"pending"});
 assert.ok(!readMunicipalBankNews(args(early,t+2)).some(x=>x.key==="municipal-bank-silence"));
});

test("Sofia takes Max's actual refusal seriously and asks only once more if he remains silent",()=>{
 const sofia={id:citySofiaId,age:30},people=[...roster,sofia];
 const silence=at+5*DAY;
 const advance=(w,t)=>advanceSofiaSpouseReaction({...args(w,t),roster:people});
 assert.equal(isSofiaBankRefusal("Нет",{direct:false}),false);
 assert.equal(isSofiaBankRefusal("Нет",{direct:true}),true);
 assert.equal(isSofiaBankRefusal("Я не буду давать интервью"),true);
 assert.equal(isSofiaBankRefusal("Не поднимай эту тему больше"),false);
 const ask=advance(world,silence);
 assert.ok(ask.city_sofia_phone_updates.items.some(r=>r.text===sofiaBankFirstAsk.warm));
 assert.equal(advance(ask,silence+DAY),ask);
 const refusal=recordSofiaBankRefusal({...args(ask,silence+H),sourceId:"real-story-turn",channel:"home"});
 assert.notEqual(refusal,ask);
 assert.equal(advance(refusal,silence+DAY),refusal);
 const next=advance(refusal,silence+H+DAY);
 assert.ok(next.city_sofia_phone_updates.items.some(r=>r.text.includes("больше не буду настаивать")));
 assert.equal(advance(next,silence+2*DAY),next);
 const approved=publishBankPublicResponse({...args(next,silence+2*DAY),kind:"pending"});
 assert.equal(approved.city_sofia_phone_updates.items.length,0);
 assert.equal(advance(approved,silence+2*DAY+H),approved);
});
