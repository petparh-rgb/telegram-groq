import {performance} from "node:perf_hooks";
// In-process, read-only observation. No message content, request IDs or
// persisted identifiers are exposed. A slow observation is not a lost lease.
const WINDOW_MS=60*60*1000;
const LIMIT=256;
const percentile=(values,p)=>{
 const sorted=[...values].sort((a,b)=>a-b);
 return sorted.length?sorted[Math.ceil(p*sorted.length)-1]:null;
};
const summarize=items=>{
 const stats=key=>({p50:percentile(items.map(x=>x[key]),0.5),p95:percentile(items.map(x=>x[key]),0.95)});
 return {count:items.length,elapsedMs:stats("elapsedMs"),waitMs:stats("waitMs"),processingMs:stats("processingMs")};
};
export function createTurnMonitor({now=()=>performance.now(),onFinished}={}){
 const active=new Map(),completed=[];
 const noop=()=>({start(){},finish(){}});
 const prune=at=>{
  while(completed.length&&(completed[0].at>at||at-completed[0].at>WINDOW_MS))completed.shift();
 };
 return {
  hasActive(scope){return [...active.values()].some(t=>scope===undefined||t.scope===scope);},
  begin(scope,channel){
   if(typeof scope!=="string"||!scope||!["telegram","mini_app"].includes(channel))return noop();
   if(active.size>=LIMIT)return noop();
   const token=Symbol(),queued=now();
   if(!Number.isFinite(queued))return noop();
   const turn={scope,channel,queued,started:null};
   active.set(token,turn);
   return {
    start(){if(active.has(token)&&turn.started===null){const at=now();if(Number.isFinite(at)&&at>=turn.queued)turn.started=at;}},
    finish(){
     if(!active.delete(token)||turn.started===null)return;
     const at=now();
     if(!Number.isFinite(at)||at<turn.started)return;
     const timing={channel,elapsedMs:Math.floor(at-turn.queued),waitMs:Math.floor(turn.started-turn.queued),processingMs:Math.floor(at-turn.started)};
     prune(at);
     completed.push({...timing,scope,at});
     if(completed.length>LIMIT)completed.shift();
     try{if(typeof onFinished==="function")onFinished({...timing});}catch{/* Telemetry must not interrupt a turn. */}
    }
   };
  },
  snapshot(scopes){
   if(!Array.isArray(scopes)||!scopes.every(x=>typeof x==="string"))return {status:"unavailable"};
   const allowed=new Set(scopes),at=now();
   if(!Number.isFinite(at))return {status:"unavailable"};
   prune(at);
   const items=[...active.values()].filter(t=>allowed.has(t.scope)).map(t=>{
    const waiting=t.started===null,elapsedMs=Math.max(0,Math.floor(at-t.queued)),phaseMs=Math.max(0,Math.floor(at-(waiting?t.queued:t.started)));
    return {channel:t.channel,phase:waiting?"waiting":"processing",elapsedMs,phaseMs,slow:elapsedMs>=60000};
   }).sort((a,b)=>b.elapsedMs-a.elapsedMs);
   const recent=completed.filter(t=>allowed.has(t.scope));
   return {status:"observed",scope:"process",capacityReached:active.size>=LIMIT,waiting:items.filter(x=>x.phase==="waiting").length,processing:items.filter(x=>x.phase==="processing").length,slow:items.filter(x=>x.slow).length,items,
    completedTiming:{windowMs:WINDOW_MS,capacity:LIMIT,meaning:"handler_finished",all:summarize(recent),telegram:summarize(recent.filter(t=>t.channel==="telegram")),mini_app:summarize(recent.filter(t=>t.channel==="mini_app"))}};
  }
 };
}
