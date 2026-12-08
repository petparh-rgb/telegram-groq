import test from "node:test";
import assert from "node:assert/strict";
import {createProviderRuntimeMonitor} from "../src/provider-runtime-monitor.js";
test("records successful fallback and exhausted chains with allowlisted diagnostic fields",()=>{
 let at=10000;const m=createProviderRuntimeMonitor({now:()=>at});
 m.record({winner:"sensenova",startedAt:8000,errors:{groq:{status:429,message:"SECRET",retryAfterMs:3000},ai_horde:new Error("cooldown"),unknown:{status:500},sensenova:{status:500}}});
 at+=100;m.record({startedAt:at-100,errors:{zai:{name:"TimeoutError"},cloudflare:{status:503}}});
 const s=m.snapshot();assert.equal(s.total,2);assert.equal(s.fallbacks,1);assert.equal(s.failed,1);
 assert.equal(s.providers.find(p=>p.provider==="groq").rateLimits,1);
 assert.equal(s.providers.find(p=>p.provider==="ai_horde").cooldowns,1);
 assert.equal(s.providers.find(p=>p.provider==="zai").timeouts,1);
 assert.equal(s.providers.find(p=>p.provider==="sensenova").successes,1);
 assert.equal(s.items[1].failures[0].retryAfterMs,3000);
 assert.ok(!JSON.stringify(s).includes("SECRET"));assert.ok(!JSON.stringify(s).includes("unknown"));
 s.items[1].failures[0].category="mutated";assert.equal(m.snapshot().items[1].failures[0].category,"rate_limited");
});
test("bounded and expiring journal distinguishes no observations from healthy status",()=>{
 let at=10000;const m=createProviderRuntimeMonitor({now:()=>at});
 assert.equal(m.snapshot().status,"not_recorded");
 for(let i=0;i<220;i++){at++;m.record({winner:"groq",startedAt:at-1});}
 const s=m.snapshot();assert.equal(s.total,200);assert.equal(s.items.length,50);assert.equal(s.truncated,true);assert.equal(s.successes,200);
 at+=3600001;assert.equal(m.snapshot().status,"not_recorded");assert.equal(m.snapshot().truncated,false);
});
test("rejects foreign winners and malformed time and never throws on invalid error payloads",()=>{
 const m=createProviderRuntimeMonitor({now:()=>1000});
 m.record({winner:"PRIVATE",startedAt:0});m.record({winner:"groq",startedAt:2000});m.record({errors:null,startedAt:0});
 assert.equal(m.snapshot().total,0);
});

test("provider timings use monotonic duration inputs and report only sanitized fields",()=>{
 const emitted=[];
 const m=createProviderRuntimeMonitor({now:()=>10000,onRecorded:value=>{emitted.push(structuredClone(value));value.failures[0].category="changed";}});
 m.record({winner:"sensenova",startedAt:9000,durationMs:1250.4,winnerDurationMs:650.8,errors:{groq:{status:429,message:"PRIVATE",providerDurationMs:123.9,retryAfterMs:2000}}});
 assert.equal(emitted.length,1);
 assert.equal(emitted[0].durationMs,1250);
 assert.equal(emitted[0].winnerDurationMs,651);
 assert.equal(emitted[0].failures[0].durationMs,124);
 assert.ok(!JSON.stringify(emitted).includes("PRIVATE"));
 assert.equal(m.snapshot().items[0].failures[0].category,"rate_limited");
});
test("observer errors and invalid winner durations do not affect the monitor",()=>{
 const m=createProviderRuntimeMonitor({now:()=>10000,onRecorded:()=>{throw Error("observer");}});
 m.record({winner:"groq",startedAt:9500,durationMs:NaN,winnerDurationMs:-1});
 m.record({startedAt:9000,durationMs:900,winnerDurationMs:500});
 const s=m.snapshot();assert.equal(s.total,2);assert.equal(s.items[1].durationMs,500);
 assert.equal(s.items[1].winnerDurationMs,null);assert.equal(s.items[0].winnerDurationMs,null);
});

test("usage totals count only reported accepted responses and distinguish missing from zero",()=>{
 const emitted=[];
 const m=createProviderRuntimeMonitor({now:()=>10000,onRecorded:e=>emitted.push(e)});
 m.record({winner:"groq",startedAt:9000,winnerUsage:{prompt_tokens:120,completion_tokens:30,private:"SECRET"}});
 m.record({winner:"groq",startedAt:9000,winnerUsage:{input_tokens:0,output_tokens:10,total_tokens:10}});
 m.record({winner:"groq",startedAt:9000});
 m.record({winner:"sensenova",startedAt:9000,winnerUsage:{total_tokens:50}});
 m.record({winner:"sensenova",startedAt:9000,winnerUsage:{prompt_tokens:-1,completion_tokens:"20",total_tokens:NaN}});
 m.record({startedAt:9000,winnerUsage:{total_tokens:1000}});
 const s=m.snapshot(),g=s.providers.find(p=>p.provider==="groq");
 assert.equal(s.usage.acceptedResponses,5);assert.equal(s.usage.reportedResponses,3);
 assert.deepEqual(s.usage.totalTokens,{reportedResponses:3,sum:210});
 assert.deepEqual(g.usage.inputTokens,{reportedResponses:2,sum:120});
 assert.deepEqual(s.providers.find(p=>p.provider==="ai_horde").usage.totalTokens,{reportedResponses:0,sum:null});
 assert.ok(!JSON.stringify(s).includes("SECRET"));assert.ok(!JSON.stringify(emitted).includes("SECRET"));
 emitted[0].winnerUsage.totalTokens=999;assert.equal(m.snapshot().usage.totalTokens.sum,210);
 s.items.find(e=>e.winnerUsage).winnerUsage.totalTokens=999;assert.equal(m.snapshot().usage.totalTokens.sum,210);
});
test("usage aggregates follow the bounded and expiring observation window",()=>{
 let at=10000;const m=createProviderRuntimeMonitor({now:()=>at});
 for(let i=0;i<201;i++){at++;m.record({winner:"groq",startedAt:at-1,winnerUsage:{total_tokens:10}});}
 assert.equal(m.snapshot().usage.totalTokens.sum,2000);
 assert.equal(m.snapshot().truncated,true);
 at+=3600001;assert.equal(m.snapshot().usage.totalTokens.sum,null);
});
