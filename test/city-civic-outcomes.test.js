import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {createCityClock,cityTimeAt,setCityClockPaused} from "../src/city-clock.js";
import {createHealthServer} from "../src/health-server.js";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {createCityTextRuntime} from "../src/city-text-runtime.js";
import {kiraId} from "../src/city-executive-assistant.js";
import {advanceProjectFunding,readCivicInstitutions,readProjectFunding,readPublicProjectFundingNews,readMaxSponsorStatus,readSponsorshipSignals} from "../src/living-world/project-funding.js";
import {applyCommercePhoneAction,readCommercePhone,parseCommercePhoneAction} from "../src/living-world/commerce-phone.js";

const D=86_400_000, now=Date.parse("2026-12-30T12:00:00Z");
const worldId="civic-verified-fixture";
const characters=[{id:kiraId,name:"Кира Левина",age:31,citySchedule:{profile_key:"max-executive-assistant"}}];
const settings=(cityMs=now)=>({worldId,characters,roster:characters,cityMs,realMs:cityMs});
const withWorld=(world,cityMs=now)=>({...settings(cityMs),world});
const start=()=>applyCommercePhoneAction({...withWorld({city_clock:createCityClock(now)}),request:{action:"imba",revision:0,payload:{}}}).world;
const school=(w,at)=>readProjectFunding(withWorld(w,at)).find(p=>p.institutionId==="school");
function direct(w,decision,amt){
 const payload={requestId:school(w).id,decision,...(amt===undefined?{}:{amount:amt})};
 return applyCommercePhoneAction({...withWorld(w,now+1),request:{action:"fund_project",revision:w.living_world_phone_revision,payload}});
}
test("a full grant progresses through committed work to a published service improvement, without more debits",()=>{
 const w=start(),funded=direct(w,"fund");
 assert.equal(funded.ok,true);
 assert.equal(school(funded.world,now+1).outcome,"working");
 const due=now+7*D+1,finished=advanceProjectFunding(withWorld(funded.world,due));
 assert.equal(school(finished,due).outcome,"complete");
 assert.equal(school(finished,due).spentAmount,2_400_000);
 assert.equal(readCivicInstitutions(withWorld(finished,due)).find(x=>x.id==="school").serviceAvailability,"expanded");
 assert.equal(readCivicInstitutions(withWorld(finished,due)).length,10);
 assert.equal(finished.living_world_city_economy,funded.world.living_world_city_economy);
 assert.equal(readPublicProjectFundingNews(withWorld(finished,due)).filter(n=>n.key.startsWith("civic-result-")).length,1);
 assert.ok(readSponsorshipSignals(withWorld(finished,due)).respect>readSponsorshipSignals(withWorld(funded.world,now+1)).respect);
 assert.strictEqual(advanceProjectFunding(withWorld(finished,due)),finished);
});
test("partial support only reserves that amount; co-funding follows the city's deadlines",()=>{
 const w=start(),small=direct(w,"partial",10),large=direct(w,"partial",1_800_000);
 const review=now+3*D+1,finish=review+7*D;
 asserts();
 function asserts(){
  assert.ok(small.ok&&large.ok);
  assert.equal(school(large.world,now+1).outcome,"seeking");
  assert.equal(readMaxSponsorStatus(withWorld(large.world,now+1)).total,1_800_000);
  assert.equal(readSponsorshipSignals(withWorld(large.world,now+1)).recognition,14);
  assert.equal(readCommercePhone(withWorld(w)).wallet.balance-readCommercePhone(withWorld(large.world,now+1)).wallet.balance,1_800_000);
  const a=advanceProjectFunding(withWorld(small.world,review)),b=advanceProjectFunding(withWorld(large.world,review));
  assert.equal(school(a,review).outcome,"delayed");assert.equal(school(b,review).outcome,"working");
  assert.equal(school(b,review).matchingAmount,600_000);
  assert.equal(school(advanceProjectFunding(withWorld(b,finish)),finish).outcome,"complete");
  assert.ok(!direct(w,"partial",2_400_000).ok);
  assert.equal(parseCommercePhoneAction({action:"fund_project",revision:1,payload:{requestId:school(w).id,decision:"fund",amount:1}}),null);
 }
});
test("refusal does not debit; manual pause prevents outcomes and legacy rows aren't backdated",()=>{
 const w=start(),denied=direct(w,"decline");
 assert.ok(denied.ok); assert.equal(denied.world.living_world_city_economy,w.living_world_city_economy);
 const due=now+3*D+1;
 const paused={...denied.world,city_clock:{...setCityClockPaused(w.city_clock,now+1,true),manualPause:true}};
 assert.strictEqual(advanceProjectFunding(withWorld(paused,due)),paused);
 assert.equal(school(advanceProjectFunding(withWorld(denied.world,due)),due).outcome,"delayed");
 const old=structuredClone(direct(w,"fund").world); delete old.living_world_project_funding.items[0].civic;
 const resumed=advanceProjectFunding(withWorld(old,now+15*D));
 assert.equal(school(resumed,now+15*D).outcome,"working");
 assert.equal(school(resumed,now+15*D).outcomeAt,now+15*D);
});
test("signed Kira conversation gives details, rejects stale reply, and debits a correctly targeted amount only once",async()=>{
 const token="test-token",id=123,auth=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"test",user:JSON.stringify({id})});
 const secret=createHmac("sha256","WebAppData").update(token).digest();
 auth.set("hash",createHmac("sha256",secret).update([...auth].map(([k,v])=>k+"="+v).join("\n")).digest("hex"));
 const headers={"X-Telegram-Init-Data":auth.toString(),"Content-Type":"application/json"};
 let row={world_id:worldId,world_state:start(),updated_at:new Date(now).toISOString()},sim=now+1,seq=0,patches=0;
 const cityText=createCityTextRuntime({now:()=>sim,withChatLock:async(id,fn)=>{assert.equal(id,"world-state:"+worldId);return fn();},
   isAuthorized:chatId=>chatId===id,resolveWorldId:async()=>worldId,loadRoster:async()=>characters,financeEnabled:()=>true,
   loadActionContext:async()=>({canAct:true}),db:async(table,query,method,body)=>{
    assert.equal(table,"bot_world_states");assert.equal(query.world_id,"eq."+worldId);
    if(method==="PATCH"){assert.equal(query.updated_at,"eq."+row.updated_at);row={...row,...structuredClone(body)};patches++;}
    return [structuredClone(row)];
   }});
 const server=createHealthServer(()=>({ready:true}),createCityMiniHandler({botToken:token,allowedUsers:new Set([id]),cityText}));
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port;
 const last=res=>res.threads.find(t=>t.id===kiraId).messages.at(-1);
 const post=payload=>fetch(url+"/city-text-send",{method:"POST",headers,body:JSON.stringify(payload)});
 const ask=(message,replyTo)=>({recipient:kiraId,nonce:"10000000-0000-4000-8000-"+String(++seq).padStart(12,"0"),message,replyTo});
 try{
  const open=last(await (await fetch(url+"/city-text",{headers})).json());
  assert.match(open.text,/Школа просит.*Срочность/u);
  const info=last(await (await post(ask("нужны детали",open.id))).json());
  assert.match(info.text,/бюджет учреждения: 4 800 000/u);
  const original=row.world_state.living_world_city_economy;
  const stale=last(await (await post(ask("выдели 1 800 000",open.id))).json());
  assert.match(stale.text,/Ничего не списано/u);
  assert.deepEqual(row.world_state.living_world_city_economy,original);
  const quote=last(await (await post(ask("нужны детали",stale.id))).json());
  const payment=ask("выдели 1 800 000",quote.id);
  sim++;
  const sent=last(await (await post(payment)).json());
  assert.match(sent.text,/взнос 1 800 000 игровых кредитов/u);
  assert.equal(school(row.world_state,cityTimeAt(row.world_state.city_clock,sim).getTime()).maxContribution,1_800_000);
  assert.equal(last(await (await post(payment)).json()).id,sent.id);
  assert.equal(patches,4);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

test("Kira links two quoted civic applications and posts both same-turn debits through the runtime",async()=>{
 const step=2*D+1, current=now+3*step;
 let w=start();
 for(let j=1;j<=3;j++)w=advanceProjectFunding(withWorld(w,now+j*step));
 const pair=w.living_world_project_funding.items.filter(r=>/kindergarten|hospital/u.test(r.projectKey));
 assert.equal(pair.length,2);
 w={...w,city_text_inbox:undefined,living_world_project_funding:{...w.living_world_project_funding,items:pair},
   city_clock:createCityClock(current)};
 let row={world_id:worldId,world_state:w,updated_at:new Date(current).toISOString()},sim=current+5000,seq=0,patches=0;
 const run=createCityTextRuntime({now:()=>sim,withChatLock:async(_,fn)=>fn(),isAuthorized:()=>true,
  resolveWorldId:async()=>worldId,loadRoster:async()=>characters,financeEnabled:()=>true,
  loadActionContext:async()=>({canAct:true}),db:async(_table,q,method,body)=>{
   if(method==="PATCH"){assert.equal(q.updated_at,"eq."+row.updated_at);row={...row,...structuredClone(body)};patches++;}
   return [structuredClone(row)];
  }});
 const last=r=>r.threads.find(t=>t.id===kiraId).messages.at(-1);
 const payload=(message,replyTo)=>({recipient:kiraId,nonce:"10000000-0000-4000-8000-"+String(++seq).padStart(12,"0"),message,replyTo});
 const initial=last(await run(123));
 const listed=last(await run(123,payload("Какие заявки?",initial.id)));
 assert.match(listed.text,/1 200 000.*\n.*6 800 000/u);
 assert.match(listed.text,/одобряю обе заявки/u);
 const details=last(await run(123,payload("Детский сад",listed.id)));
 assert.match(details.text,/1 200 000/u);
 const orig=row.world_state;
 const wrongTarget=last(await run(123,payload("Одобряю обе заявки",details.id)));
 assert.match(wrongTarget.text,/Ничего не списано/u);
 assert.deepEqual(row.world_state.living_world_city_economy,orig.living_world_city_economy);
 const stale=last(await run(123,payload("Одобряю обе заявки",listed.id)));
 assert.match(stale.text,/Ничего не списано/u);
 assert.deepEqual(row.world_state.living_world_city_economy,orig.living_world_city_economy);
 const retryQuote=last(await run(123,payload("Какие заявки?",stale.id)));
 const payment=payload("Оплати обе заявки",retryQuote.id);
 const confirmed=last(await run(123,payment));
 assert.match(confirmed.text,/Всего списано 8 000 000/u);
 assert.equal(patches,6);
 assert.equal(last(await run(123,payment)).id,confirmed.id);
 assert.equal(patches,6);
 const paid=readProjectFunding(withWorld(row.world_state,sim+40000));
 assert.deepEqual(paid.map(p=>p.status),["funded","funded"]);
 const remaining=readCommercePhone(withWorld(row.world_state,sim+40000)).wallet;
 assert.equal(remaining.balance,92_005_000);
 assert.equal(remaining.journal.filter(t=>t.kind==="project_grant").length,2);
});

test("insufficient total balance does not commit one of two approved grants",async()=>{
 const {appendCityText}=await import("../src/city-text-inbox.js");
 const {resolveCityTextAction}=await import("../src/city-text-actions.js");
 const {debitPlayerProjectGrant}=await import("../src/living-world/city-economy.js");
 const {financeRoster}=await import("../src/living-world/finance-player.js");
 const step=2*D+1, current=now+step;
 let w=advanceProjectFunding(withWorld(start(),current));
 const pair=readProjectFunding(withWorld(w,current));
 assert.equal(pair.length,2);
 const f=financeRoster(characters,worldId,w.living_world_finance_player_id);
 const keep=pair[0].amount+1;
 const debit=debitPlayerProjectGrant({...withWorld(w,current+1),...f,previous:w.living_world_city_economy,
   grantId:"a".repeat(32),amount:100_005_000-keep,sequence:2});
 assert.ok(debit.ok);
 w={...w,living_world_city_economy:debit.state};
 w=appendCityText({...withWorld(w,current+2),senderId:kiraId,recipientId:"max",
   text:"Две подтверждённые заявки",eventKey:"two-synthetic",actionRef:"project-pair:"+pair.map(p=>p.id).join(":")});
 const result=resolveCityTextAction({...withWorld(w,current+10),financeEnabled:true,requireReplyTarget:true,
   payload:{recipient:kiraId,message:"Одобряю обе заявки",replyTo:w.city_text_inbox.rows.at(-1).id}});
 assert.match(result.text,/Ничего не списано/u);
 assert.strictEqual(result.world,w);
});
