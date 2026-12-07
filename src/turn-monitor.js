import {performance} from "node:perf_hooks";
// In-process, read-only observation. No message content, request IDs or
// persisted identifiers are exposed. A slow observation is not a lost lease.
export function createTurnMonitor({now=()=>performance.now()}={}){
 const active=new Map(),limit=256;
 const noop=()=>({start(){},finish(){}});
 return {
  begin(scope,channel){
   if(typeof scope!=="string"||!scope||!["telegram","mini_app"].includes(channel))return noop();
   if(active.size>=limit)return noop();
   const token=Symbol(),queued=now();
   if(!Number.isFinite(queued))return noop();
   const turn={scope,channel,queued,started:null};
   active.set(token,turn);
   return {
    start(){if(active.has(token)&&turn.started===null)turn.started=now();},
    finish(){active.delete(token);}
   };
  },
  snapshot(scopes){
   if(!Array.isArray(scopes)||!scopes.every(x=>typeof x==="string"))return {status:"unavailable"};
   const allowed=new Set(scopes),at=now();
   const items=[...active.values()].filter(t=>allowed.has(t.scope)).map(t=>{
    const waiting=t.started===null,elapsedMs=Math.max(0,Math.floor(at-t.queued)),phaseMs=Math.max(0,Math.floor(at-(waiting?t.queued:t.started)));
    return {channel:t.channel,phase:waiting?"waiting":"processing",elapsedMs,phaseMs,slow:elapsedMs>=60000};
   }).sort((a,b)=>b.elapsedMs-a.elapsedMs);
   return {status:"observed",scope:"process",capacityReached:active.size>=limit,waiting:items.filter(x=>x.phase==="waiting").length,processing:items.filter(x=>x.phase==="processing").length,slow:items.filter(x=>x.slow).length,items};
  }
 };
}
