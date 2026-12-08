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
