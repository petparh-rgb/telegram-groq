import test from "node:test";
import assert from "node:assert/strict";
import {cityBankClients,cityEligibleVoters,cityPopulation} from "../src/city-background-population.js";
import {readBackgroundEngagement,cityElectionParticipation} from "../src/city-background-engagement.js";
import {initializeMunicipalBank,readMunicipalBankBudget,readMunicipalBankNews,advanceMunicipalBank} from "../src/living-world/municipal-bank-sale.js";
const H=3600000,at=Date.parse("2026-12-10T12:00Z");
const worldId="audience",event={id:"e".repeat(32),at,discussionTopic:"municipal-bank-clients"};
test("four million bank depositors are a share of the aggregate population, not extra residents",()=>{
 assert.equal(cityBankClients,4_000_000);
 assert.equal(cityBankClients*3,cityPopulation*2);
 const empty={world:{},worldId,cityMs:at,roster:[]};
 const w=initializeMunicipalBank(empty);
 assert.equal(readMunicipalBankBudget({...empty,world:w}).bankClients,4_000_000);
 const news=readMunicipalBankNews({...empty,world:w,cityMs:at+6*H}).find(x=>x.key==="municipal-bank-clients");
 assert.match(news.title,/4\s000\s000 вкладчиков/u);assert.match(news.text,/не меняет остатки/u);
 const bailout=readMunicipalBankNews({...empty,world:w,cityMs:at+6*H}).find(x=>x.key==="municipal-bank-announcement");
 assert.match(bailout.text,/4\s000\s000 вкладчиков/u);
});
test("engagement grows with age, stable across reloads, visible for social/news only, not future posts",()=>{
 const view=(post,t,mode="news")=>readBackgroundEngagement(post,{worldId,mode,cityMs:t});
 assert.equal(view(event,at-1),null);
 assert.equal(view(event,at+H,"mature"),null);
 assert.equal(view({...event,at:null},at+H),null);
 for(const mode of ["public","news"]){
  const first=view(event,at+H,mode),last=view(event,at+48*H,mode);
  assert.ok(last.likes>first.likes);
  assert.ok(last.likes<=cityBankClients);
  assert.ok(last.commentCount>=last.samples.length&&last.samples.length>0);
  assert.ok(last.samples.length<=5);
  assert.ok(last.samples.every(x=>!("actorId" in x)));
  assert.deepEqual(view(event,at+48*H,mode),last);
 }
 assert.ok(view(event,at+48*H).likes>view({...event,discussionTopic:"cafe"},at+48*H).likes);
});
test("votes conserve all ballots, customer turnout rises when sold, and a close election can go either way",()=>{
 const base={eligible:cityEligibleVoters,clients:cityBankClients,population:cityPopulation,support:50,pressure:20};
 const turn=opts=>cityElectionParticipation({...base,...opts});
 let win=0,lose=0;
 for(let seed=0;seed<128;seed++){
  const no=turn({sale:false,seed}),yes=turn({sale:true,seed});
  for(const tally of [no,yes]){
   assert.ok(tally.ballots<=tally.eligible);
   assert.ok(tally.clientBallots<=tally.clientEligible&&tally.clientBallots<=tally.ballots);
   assert.equal(tally.clientEligible,3_160_000);
   assert.equal(tally.incumbentVotes+tally.challengerVotes,tally.ballots);
   assert.notEqual(tally.incumbentVotes,tally.challengerVotes);
  }
  assert.ok(yes.clientBallots>no.clientBallots);
  if(yes.incumbentVotes>yes.challengerVotes)win++;else lose++;
 }
 assert.ok(win>0&&lose>0);
});
test("the election persists the tally once and does not invent a result while the city is paused",()=>{
 const roster=[
  {id:"e45b1892-d41c-4fdd-a206-220d289ea1ab",name:"Андрей Ветров",age:42,citySchedule:{profile_key:"city-mayor"}},
  {id:"0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d",name:"Виктор Гранов",age:48}];
 const w=initializeMunicipalBank({world:{},worldId,cityMs:at,roster});
 const cityMs=w.city_municipal_bank.electionAt;
 const scope={worldId,cityMs,roster};
 assert.equal(advanceMunicipalBank({...scope,world:{...w,city_clock:{paused:true}}}).city_municipal_bank.result,null);
 const next=advanceMunicipalBank({...scope,world:w});
 const result=next.city_municipal_bank.result;
 assert.equal(result.tally.eligible,4_740_000);
 assert.equal(result.incumbentRetained,result.tally.incumbentVotes>result.tally.challengerVotes);
 assert.strictEqual(advanceMunicipalBank({...scope,world:next}),next);
 const post=readMunicipalBankNews({...scope,world:next}).find(x=>x.key==="municipal-bank-election");
 assert.match(post.text,/Явка.+избирателей/u);
});