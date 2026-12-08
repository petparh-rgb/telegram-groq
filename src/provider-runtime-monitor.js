import {classifyProviderError} from "./provider-diagnostics.js";
const providers=["groq","ai_horde","sensenova","yandex","zai","cloudflare","gigachat"];
const categories=new Set(["cooldown","content_filtered","authentication","timeout","request_too_large","rate_limited","invalid_request","upstream_error","network","provider_error"]);
const windowMs=3600000,capacity=200,detailLimit=50;
const time=v=>Number.isSafeInteger(v)&&v>=0;
const bounded=(v,max)=>Number.isFinite(v)&&v>=0?Math.min(max,Math.round(v)):null;
// Process-local observation only. No prompts, keys, model payloads, user
// identifiers, exception messages or arbitrary strings are retained.
export function createProviderRuntimeMonitor({now=Date.now,onRecorded}={}){
 let events=[],droppedAt=null;
 const prune=at=>{events=events.filter(e=>e.at<=at&&at-e.at<=windowMs);if(droppedAt!==null&&(droppedAt>at||at-droppedAt>windowMs))droppedAt=null;};
 return {
  record({winner=null,errors={},startedAt,durationMs,winnerDurationMs=null}={}){
   try{
    const at=now();
    if(!time(at)||!time(startedAt)||startedAt>at||winner!==null&&!providers.includes(winner))return;
    const failures=[];
    for(const provider of providers){
     if(provider===winner||!Object.hasOwn(errors,provider)||!errors[provider])continue;
     const error=errors[provider],category=classifyProviderError(error);
     if(!categories.has(category))continue;
     const rawStatus=Number(error.status??error.response?.status);
     failures.push({provider,category,httpStatus:Number.isInteger(rawStatus)&&rawStatus>=100&&rawStatus<=599?rawStatus:null,
      durationMs:bounded(error.providerDurationMs,windowMs),retryAfterMs:bounded(error.retryAfterMs,86400000)});
    }
    prune(at);
    const event={at,winner,outcome:winner?(failures.length?"fallback":"success"):"failed",durationMs:bounded(durationMs,windowMs)??bounded(at-startedAt,windowMs),winnerDurationMs:winner?bounded(winnerDurationMs,windowMs):null,failures};
    events.push(event);
    if(events.length>capacity){droppedAt=events[0].at;events.shift();}
    try{if(typeof onRecorded==="function")onRecorded({winner:event.winner,outcome:event.outcome,durationMs:event.durationMs,winnerDurationMs:event.winnerDurationMs,failures:event.failures.map(f=>({...f}))});}catch{/* Observer failure must not affect requests. */}
   }catch{/* Observability must never alter provider behavior. */}
  },
  snapshot(){
   const at=now();if(!time(at))return {status:"unavailable"};
   prune(at);
   const summary=providers.map(provider=>{
    const successes=events.filter(e=>e.winner===provider);
    const failures=events.flatMap(e=>e.failures.filter(f=>f.provider===provider).map(f=>({...f,at:e.at})));
    const last=failures.at(-1),lastSuccess=successes.at(-1);
    return {provider,successes:successes.length,failures:failures.filter(f=>f.category!=="cooldown").length,cooldowns:failures.filter(f=>f.category==="cooldown").length,
     rateLimits:failures.filter(f=>f.category==="rate_limited").length,timeouts:failures.filter(f=>f.category==="timeout").length,
     lastFailureAt:last?.at??null,lastFailureCategory:last?.category??null,lastSuccessAt:lastSuccess?.at??null};
   });
   return {status:events.length?"observed":"not_recorded",scope:"process",windowMs,capacity,truncated:droppedAt!==null,observedAt:at,
    total:events.length,successes:events.filter(e=>e.outcome==="success").length,fallbacks:events.filter(e=>e.outcome==="fallback").length,failed:events.filter(e=>e.outcome==="failed").length,
    providers:summary,items:events.slice(-detailLimit).reverse().map(e=>({...e,failures:e.failures.map(f=>({...f}))}))};
  }
 };
}
