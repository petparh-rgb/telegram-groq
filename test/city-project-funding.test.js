import test from "node:test";
import assert from "node:assert/strict";
import {advanceNamedLifePlans} from "../src/living-world/resident-life-plans.js";
import {advanceProjectFunding,formatProjectFundingContext,readMaxSponsorStatus,readPublicProjectFundingNews,
 readProjectFunding,readSponsorshipSignals} from "../src/living-world/project-funding.js";
import {applyCommercePhoneAction,readCommercePhone,parseCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {readEconomyAccounts} from "../src/living-world/city-economy.js";
import {readCitySocial} from "../src/city-social.js";

const sofia="a68131a1-65b5-4fcc-a948-6ac7bc136c70",alina="5cd10d42-9b81-401b-91f1-ac6c96bdaf64";
const roman="b8b7189f-29d0-4f06-8a43-d91912128f5f",mayor="e45b1892-d41c-4fdd-a206-220d289ea1ab";
const owner="0129819b-5b1b-4509-bca6-8b4fc08f99ca",barista="a46fce3f-2f9c-4759-8283-0b7b31f6480a";
const characters=[
  {id:sofia,name:"София",age:30},{id:alina,name:"Алина",age:29},{id:roman,name:"Роман",age:35},
  {id:mayor,name:"Андрей Ветров",age:48,citySchedule:{profile_key:"city-mayor"}},
  {id:owner,name:"Артём",age:35},
  {id:barista,name:"Мария",age:28,citySchedule:{profile_key:"maria_barista"}},
];
const time=Date.parse("2026-12-11T13:00:00Z");
const base={worldId:"w",characters,cityMs:time,realMs:time,confirmedLocationId:"homehall"};
const without={living_world_resident_life_plans:advanceNamedLifePlans({...base,world:{}})};
const enabled=applyCommercePhoneAction({...base,world:without,request:{action:"imba",revision:0,payload:{}}});
const world=enabled.world;
const rows=readProjectFunding({...base,world});
const quote=(row,decision="fund",revision=1)=>({action:"fund_project",revision,payload:{requestId:row.id,decision}});
const apply=(request,w=world,offset=1)=>applyCommercePhoneAction({...base,world:w,request,cityMs:time+offset,realMs:time+offset});

test("in IMBA verified residents, venue representatives and the registered mayor submit fixed-price requests; creation debits nothing",()=>{
 assert.ok(enabled.ok);
 assert.strictEqual(advanceProjectFunding({...base,world:without}),without);
 assert.equal(rows.length,5);
 assert.equal(rows.find(r=>r.requesterId===mayor).category,"civic");
 assert.equal(rows.find(r=>r.requesterId===owner).role,"Владелец ресторана");
 assert.equal(rows.find(r=>r.requesterId===roman).status,"pending");
 assert.equal(readCommercePhone({...base,world}).wallet.balance,100005000);
 assert.equal(readCommercePhone({...base,world}).sponsorship.projects,0);
 assert.strictEqual(advanceProjectFunding({...base,world}),world);
 assert.equal(advanceProjectFunding({...base,world:{...world,living_world_project_funding:undefined},
   characters:characters.map(c=>c.id===mayor?{...c,citySchedule:{profile_key:"not-mayor"}}:c)}).living_world_project_funding.items.some(r=>r.requesterId===mayor),false);
});

test("one explicit confirmation debits only the project budget; replay, a client price and another world are rejected",()=>{
 const grant=rows.find(r=>r.requesterId===roman),result=apply(quote(grant));
 assert.ok(result.ok);
 const wallet=readCommercePhone({...base,world:result.world,realMs:time+1}).wallet;
 assert.equal(wallet.balance,100005000-grant.amount);
 assert.equal(wallet.journal.at(-1).kind,"project_grant");
 assert.equal(readEconomyAccounts(result.world.living_world_city_economy,"w",time+1).find(r=>r.actorId===roman),undefined);
 assert.ok(!apply(quote(grant),result.world,2).ok);
 assert.ok(!apply(quote(grant,"fund",2),result.world,2).ok);
 assert.equal(parseCommercePhoneAction({...quote(grant),payload:{...quote(grant).payload,amount:1}}),null);
 assert.ok(!applyCommercePhoneAction({...base,worldId:"foreign",world,request:quote(grant)}).ok);
 assert.match(formatProjectFundingContext({...base,world:result.world,actorId:roman,cityMs:time+1}),/целевой игровой бюджет/u);
 assert.equal(formatProjectFundingContext({...base,world:result.world,actorId:"unrelated",cityMs:time+1}),"");
});

test("decline or expired application never changes the balance; personal loyalty is separate from public recognition",()=>{
 const grant=rows.find(r=>r.requesterId===alina);
 const denied=apply(quote(grant,"decline"));
 assert.ok(denied.ok);
 assert.equal(denied.world.living_world_city_economy,world.living_world_city_economy);
 assert.equal(readProjectFunding({...base,world:denied.world,cityMs:time+1}).find(r=>r.id===grant.id).status,"declined");
 assert.ok(!apply(quote(grant),world,6*86_400_000).ok);
 const funded=apply(quote(grant));
 assert.equal(readSponsorshipSignals({...base,world:funded.world,actorId:alina,cityMs:time+1}).loyalty,10);
 assert.equal(readSponsorshipSignals({...base,world:funded.world,actorId:roman,cityMs:time+1}).loyalty,0);
 assert.equal(readSponsorshipSignals({...base,world:funded.world,actorId:roman,cityMs:time+1}).recognition,0);
 assert.deepEqual(readPublicProjectFundingNews({...base,world:funded.world,cityMs:time+1}),[]);
});

test("the public project changes Max's recognition and respect, and produces one truthful City news story",()=>{
 const grant=rows.find(r=>r.requesterId===mayor),result=apply(quote(grant));
 const core={...base,world:result.world,cityMs:time+1,realMs:time+1};
 const status=readMaxSponsorStatus(core);
 assert.equal(status.title,"Спонсор развития города");
 const marks=readSponsorshipSignals({...core,actorId:roman});
 assert.equal(marks.recognition,18);assert.equal(marks.respect,12);assert.equal(marks.loyalty,0);
 const feed=readCitySocial({...core,roster:characters,news:true});
 assert.equal(feed.posts.filter(p=>p.title.includes("Максим поддержал")).length,1);
 assert.match(feed.posts[0].text,/работы ещё не подтверждены/u);
 assert.doesNotMatch(feed.posts[0].text,/650\s?000|100005000/u);
 assert.match(formatProjectFundingContext({...core,actorId:roman}),/спонсор развития города/u);
});

import {readCityText,sendCityText,appendCityText} from "../src/city-text-inbox.js";
import {projectInvitationMessages,resolveCityTextAction} from "../src/city-text-actions.js";
test("resident asks with the price; a yes in that thread debits once; a no debits nothing",()=>{
 const settings={...base,roster:characters,financeEnabled:true,cityMs:time+10,realMs:time+10};
 const snapshot=projectInvitationMessages({...settings,world});
 const grant=rows.find(r=>r.requesterId===roman);
 const msgs=readCityText({...settings,world:snapshot});
 assert.match(msgs.threads.find(x=>x.id===roman).messages.at(-1).text,/40 000 игровых кредитов/u);
 const nonce="10000000-0000-4000-8000-000000000005";
 function respond(snapshot,recipient,message){
  const payload={recipient,message,nonce};
  return sendCityText({...settings,world:snapshot,payload,resolveReply:p=>resolveCityTextAction({...settings,world:snapshot,payload:p})});
 }
 const rejected=respond(snapshot,roman,"Нет");
 assert.equal(readProjectFunding({...settings,world:rejected.world}).find(r=>r.id===grant.id).status,"declined");
 assert.equal(rejected.world.living_world_city_economy,snapshot.living_world_city_economy);
 const loose=respond(snapshot,sofia,"Да");
 assert.equal(loose.world.living_world_city_economy,snapshot.living_world_city_economy);
 const later=appendCityText({...settings,world:snapshot,senderId:roman,recipientId:"max",text:"Привет!",eventKey:"new-message"});
 assert.equal(respond(later,roman,"Да").world.living_world_city_economy,snapshot.living_world_city_economy);
 const accepted=respond(snapshot,roman,"Да");
 assert.equal(readProjectFunding({...settings,world:accepted.world}).find(r=>r.id===grant.id).status,"funded");
 assert.equal(readCommercePhone({...base,world:accepted.world,realMs:time+10}).wallet.balance,100005000-grant.amount);
 assert.equal(respond(accepted.world,roman,"Да").duplicate,true);
 assert.match(readCityText({...settings,world:accepted.world}).threads.find(x=>x.id===roman).messages.at(-1).text,/выделено 40 000/u);
});

test("a resident repeats the exact funding request when asked; a later yes retains that verified quote",()=>{
 const settings={...base,roster:characters,financeEnabled:true,cityMs:time+10,realMs:time+10};
 const snapshot=projectInvitationMessages({...settings,world});
 const ask=message=>({recipient:roman,message,nonce:"10000000-0000-4000-8000-000000000005"});
 const say=(from,payload)=>sendCityText({...settings,world:from,payload,resolveReply:p=>resolveCityTextAction({...settings,world:from,payload:p})}).world;
 const repeated=say(snapshot,ask("Что ты хочешь?"));
 const thread=readCityText({...settings,world:repeated}).threads.find(x=>x.id===roman);
 assert.match(thread.messages.at(-1).text,/40 000 игровых кредитах/u);
 assert.equal(thread.messages.at(-1).actionRef,undefined);
 const granted=say(repeated,{...ask("Да"),nonce:"10000000-0000-4000-8000-000000000006"});
 assert.equal(readProjectFunding({...settings,world:granted}).find(x=>x.requesterId===roman).status,"funded");
});

test("confirmed visits trigger distinct requests at a bounded pace without creating payments",()=>{
 const mark="7e04ae83-60ac-4260-9d50-799602c05762",reporter="99b2b099-9d7a-4bf1-84ad-6ae826d25461";
 const residents=[...characters,{id:mark,name:"Марк",age:31,citySchedule:{profile_key:"mark_photographer"}},
  {id:reporter,name:"Дарья Лебедева",age:32,citySchedule:{profile_key:"city-journalist"}}];
 const context={...base,characters:residents,roster:residents,financeEnabled:true};
 const visit=(actorId,id,cityMs=time,extra={})=>({actorId,id,cityMs,worldId:"w",type:"arrive",locationId:"officework",...extra});
 const fake={...world,living_world_execution:{journal:[visit(mark,"lw-8",time,{type:"depart"}),visit(mark,"lw-9",time,{worldId:"foreign"}),visit(mark,"lw-10",time+100)]}};
 assert.strictEqual(advanceProjectFunding({...context,world:fake}),fake);
 const arrived={...world,living_world_execution:{journal:[visit(mark,"lw-11"),visit(reporter,"lw-12",time-10)]}};
 const requested=advanceProjectFunding({...context,world:arrived});
 const list=readProjectFunding({...context,world:requested});
 assert.equal(list.length,rows.length+1);
 assert.equal(list.find(x=>x.requesterId===mark)?.amount,68000);
 assert.equal(list.some(x=>x.requesterId===reporter),false);
 assert.equal(requested.living_world_city_economy,world.living_world_city_economy);
 assert.strictEqual(advanceProjectFunding({...context,world:requested}),requested);
 const inbox=readCityText({...context,world:requested});
 assert.match(inbox.threads.find(t=>t.id===mark).messages.at(-1).text,/выставку.*68 000/);
 const dayLater={...context,cityMs:time+86_400_000,realMs:time+86_400_000};
 const later=advanceProjectFunding({...dayLater,world:requested});
 assert.equal(readProjectFunding({...dayLater,world:later}).find(x=>x.requesterId===reporter)?.amount,44000);
 const grant=list.find(x=>x.requesterId===mark);
 const paid=applyCommercePhoneAction({...context,world:requested,cityMs:time+1,realMs:time+1,request:quote(grant)});
 assert.equal(paid.ok,true);
 assert.equal(readCommercePhone({...context,world:paid.world,cityMs:time+1,realMs:time+1}).wallet.balance,100005000-grant.amount);
 assert.equal(applyCommercePhoneAction({...context,world:paid.world,cityMs:time+2,realMs:time+2,request:quote(grant,"fund",2)}).ok,false);
});

test("chat confirmations bind to the visible prompt and old requests stay out of newer conversations",async()=>{
 const {createCityTextRuntime}=await import("../src/city-text-runtime.js");
 const cityMs=time+100;
 const ctx={...base,roster:characters,financeEnabled:true,cityMs,realMs:cityMs};
 let row={world_id:ctx.worldId,world_state:projectInvitationMessages({...ctx,world}),updated_at:new Date(cityMs-100).toISOString()};
 const run=createCityTextRuntime({now:()=>cityMs,loadRoster:async()=>characters,resolveWorldId:async()=>ctx.worldId,
  isAuthorized:()=>true,financeEnabled:()=>true,withChatLock:async(_,action)=>action(),
  db:async(_table,_query,method,body)=>{if(method==="PATCH")row={...row,...body};return [structuredClone(row)];}});
 const latest=out=>out.threads.find(t=>t.id===roman).messages.at(-1);
 const original=latest(await run(123));
 const say=(n,message,replyTo)=>run(123,{recipient:roman,message,nonce:"10000000-0000-4000-8000-"+String(n).padStart(12,"0"),replyTo});
 const initialFunds=row.world_state.living_world_city_economy;
 for(let n=0;n<28;n++)row.world_state=appendCityText({...ctx,world:row.world_state,senderId:n%2?roman:"max",
  recipientId:n%2?"max":roman,eventKey:"later:"+n,text:"Кофейный разговор "+n});
 const rendered=latest(await run(123));
 assert.match(rendered.text,/Кофейный разговор 27/u);
 await say(30,"Да",rendered.id);
 await say(31,"Да",original.id);
 assert.deepEqual(row.world_state.living_world_city_economy,initialFunds);
 const refreshed=latest(await say(32,"Что ты хочешь?",null));
 assert.match(refreshed.text,/40 000 игровых кредитах/u);
 assert.match(latest(await say(33,"Да",refreshed.id)).text,/выделено 40 000/u);
 assert.equal(readProjectFunding({...ctx,world:row.world_state}).find(r=>r.requesterId===roman).status,"funded");
});
