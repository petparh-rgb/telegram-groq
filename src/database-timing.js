import {performance} from "node:perf_hooks";

// Observation only: do not log URL filters, bodies, response text or credentials.
export async function observeDatabaseRequest(table, method, task, report, {now=()=>performance.now(),slowMs=500}={}) {
  let start;
  try {start=now();} catch {}
  let ok=false;
  try {
    const result=await task();
    ok=true;
    return result;
  } finally {
    try {
      const elapsedMs=Math.round(now()-start);
      if(Number.isFinite(elapsedMs)&&elapsedMs>=0&&(!ok||elapsedMs>=slowMs)){
        const operation=typeof method==="string"&&["GET","HEAD","POST","PATCH","PUT","DELETE"].includes(method.toUpperCase())?method.toUpperCase():"OTHER";
        const resource=typeof table==="string"&&/^(?:rpc\/)?[a-z_][a-z0-9_]{0,80}$/.test(table)?table:"other";
        report({resource,operation,elapsedMs,ok});
      }
    } catch { /* telemetry must not affect database behavior */ }
  }
}
