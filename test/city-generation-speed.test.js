import test from "node:test";
import assert from "node:assert/strict";
import {buildCityFastPlan,CITY_PLANNER_BUDGET,CITY_VERIFIER_BUDGET,createCityStageLimits,
  createCityStageRecorder,createCityDeferredArchive} from "../src/city-generation-speed.js";
import { resolveCharacterMentions } from "../src/character-mentions.js";
import { selectStoryResponders } from "../src/story-turn.js";

const cast = [
  {id:"a", name:"Инга"}, {id:"b", name:"Анна"}, {id:"c",name:"Дмитрий"},
];

test("direct two- and three-person turns skip one planner request without dropping active responders", () => {
  const turn = "Дима, что думаешь?";
  for(const size of [2,3]){
    const chars=cast.slice(-size);
    const plan=buildCityFastPlan({characters:chars,text:turn,resolution:resolveCharacterMentions(turn,chars)});
    assert.ok(plan);
    assert.deepEqual(selectStoryResponders(plan,chars,turn).map(x=>x.id),chars.map(x=>x.id));
  }
  assert.ok(buildCityFastPlan({characters:cast.slice(0,1),text:"Что нового?"}));
});

test("mentions inside description, wider casts, arrivals, and ambiguous vocatives keep the planner",()=>{
  for (const text of ["Я спросил Дмитрия о встрече", "*Дмитрий входит в дверь*", "Инга и Анна, что думаете?"]){
    assert.equal(buildCityFastPlan({characters:cast,text,resolution:resolveCharacterMentions(text,cast)}),null);
  }
  const text="Анна, расскажи.";
  assert.equal(buildCityFastPlan({characters:[...cast,{id:"d",name:"Роман"}],text,resolution:resolveCharacterMentions(text,cast)}),null);
  assert.equal(buildCityFastPlan({characters:cast,text,resolution:resolveCharacterMentions(text,cast),arrivals:["b"]}),null);
  const two=[{id:"x",name:"Анна Иванова"},{id:"y",name:"Анна Смирнова"}];
  assert.equal(buildCityFastPlan({characters:two,text,resolution:resolveCharacterMentions(text,two)}),null);
});

test("a format retry cannot restart the planner or verifier stage deadline",()=>{
  for(const config of [CITY_PLANNER_BUDGET,CITY_VERIFIER_BUDGET]){
    let now=0;
    const limits=createCityStageLimits(config,()=>now);
    assert.deepEqual(limits(),{providerTimeoutMs:config.totalMs,providerAttemptTimeoutMs:config.attemptMs,skipSenseNovaLengthRetry:true});
    now=config.totalMs-5000;
    assert.equal(limits().providerTimeoutMs,5000);
    now=config.totalMs;
    assert.throws(limits,{code:"AI_DEADLINE_EXCEEDED"});
  }
});

test("logs distinguish work and delivery without story text or IDs",async()=>{
  let t=100;
  const logs=[];
  const recorder=createCityStageRecorder({log:x=>logs.push(x),now:()=>t});
  await recorder.step("verification",async()=>{t=480;});
  t=600;
  recorder.event("delivered",{mode:"group",count:3});
  assert.deepEqual(logs,[
    {source:"mini_app",stage:"verification",status:"ok",elapsedMs:380},
    {source:"mini_app",stage:"delivered",elapsedMs:500,mode:"group",count:3},
  ]);
});

test("queued archive waits for idle, coalesces cutoffs, and preserves a requested flush",async()=>{
  let idle=false;
  const calls=[], schedule=[];
  const worker=createCityDeferredArchive({
    run:async (...args)=>calls.push(args), canStart:()=>idle,
    schedule: fn => {schedule.push(fn); return 42;},
  });
  const a={id:"story",key:"old"}, b={id:"story",key:"latest"};
  worker.enqueue(a,{maxMessageId:"90071992547409930",flushAll:true});
  worker.enqueue(b,{maxMessageId:"90071992547409931"});
  worker.enqueue(a,{maxMessageId:"90071992547409929"});
  assert.equal(schedule.length,1);
  await schedule.shift()();
  assert.equal(calls.length,0);
  assert.equal(schedule.length,1);
  idle=true;
  await schedule.shift()();
  assert.deepEqual(calls,[[b,{flushAll:true,maxMessageId:"90071992547409931"}]]);
});

test("foreground story reply has a shared deadline and caps ordinary answer length", async()=>{
 const {createStoryReplyLimits}=await import("../src/city-generation-speed.js");
 let now=0;
 const limits=createStoryReplyLimits({ordinary:true,now:()=>now});
 assert.deepEqual(limits(900),{providerTimeoutMs:30000,providerAttemptTimeoutMs:12000,max_tokens:600});
 now=24000;
 assert.deepEqual(limits(300),{providerTimeoutMs:6000,providerAttemptTimeoutMs:12000,max_tokens:300});
 now=30000;
 assert.throws(()=>limits(900),{code:"AI_DEADLINE_EXCEEDED"});
 const transportOnly=createStoryReplyLimits({now:()=>0});
 assert.equal(transportOnly(1400).max_tokens,1400);
});
