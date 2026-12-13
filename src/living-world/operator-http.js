// Separate operator endpoint. No writes, world tick, LLM or raw state responses.
import {verifyCityInitData} from "../city-mini-auth.js";
import {projectLivingWorldOperator} from "./operator-projection.js";
import {readOperatorTelemetry} from "./operator-telemetry.js";
const headers={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'"};
export function parseOperatorAdmins(value,allowedUsers){
 if(typeof value!=="string"||!value.trim()||value.length>1024)return new Set();
 const parts=value.split(",").map(x=>x.trim());
 if(parts.some(x=>!/^\d+$/.test(x)||!Number.isSafeInteger(Number(x))||Number(x)<=0||!allowedUsers?.has(Number(x))))return new Set();
 return new Set(parts.map(Number));
}
export function createOperatorReadHandler({botToken,allowedUsers,admins,enabled=false,isReady=()=>false,loadSnapshot,loadProviderDiagnostics,loadRuntimeDiagnostics,now=Date.now,timeoutMs=15000}={}){
 const inFlight=new Set(),lastRead=new Map();
 const cooldownMs=5000;
 const deadline=Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=30000?timeoutMs:15000;
 return function handle(request,response,path){
  if(path!=="/city-world-control")return false;
  let responded=false;
  const send=(status,body)=>{
   if(responded||response.destroyed||response.writableEnded)return;
   responded=true;
   response.writeHead(status,status===429?{...headers,"retry-after":"5"}:headers);
   response.end(JSON.stringify(body));
  };
  if(request.method!=="GET"){send(405,{error:"method_not_allowed"});return true;}
  if(!enabled){send(404,{error:"not_found"});return true;}
  const userId=verifyCityInitData(request.headers?.["x-telegram-init-data"],botToken,allowedUsers,now());
  if(userId===null){send(401,{error:"unauthorized"});return true;}
  if(!admins?.has(userId)){send(403,{error:"forbidden"});return true;}
  if(!isReady()||typeof loadSnapshot!=="function"){send(503,{error:"unavailable"});return true;}
  const started=now(),previous=lastRead.get(userId);
  if(inFlight.has(userId)||previous!==undefined&&started-previous<cooldownMs){send(429,{error:"busy"});return true;}
  inFlight.add(userId);lastRead.set(userId,started);
  // Respond by a fixed deadline, but keep the per-user lease until the
  // underlying read settles; a timed-out request must not multiply DB load.
  const timer=setTimeout(()=>send(504,{error:"timeout"}),deadline);
  void Promise.resolve().then(()=>loadSnapshot(userId)).then(snapshot=>{
   if(responded||response.destroyed||response.writableEnded)return;
   if(!isReady()){send(503,{error:"unavailable"});return;}
   const data=projectLivingWorldOperator(snapshot);
   if(data.status!=="snapshot"){send(503,{error:"unavailable"});return;}
   const telemetry=readOperatorTelemetry({worldId:snapshot.worldId,state:snapshot.world.living_world_operator_telemetry,actorIds:data.residents.map(r=>r.actorId),now:snapshot.realMs});
   // A successful HTTP/DB read is evidence of this request only; never
   // turn it into a claim of full Railway or Supabase health.
   const observedAt=now(),elapsedMs=snapshot.readEvidence?.elapsedMs;
   const readChecks=[{id:"railway",status:"request_served",observedAt}];
   if(snapshot.readEvidence?.databaseReadCompleted===true&&Number.isSafeInteger(elapsedMs)&&elapsedMs>=0)
    readChecks.push({id:"supabase",status:"scoped_read_completed",observedAt:snapshot.realMs,elapsedMs});
   let providerDiagnostics,runtimeDiagnostics;
   // This is a trusted process-local projection, only after authentication.
   try{if(typeof loadProviderDiagnostics==="function")providerDiagnostics=loadProviderDiagnostics();}catch{/* Optional diagnostics cannot break the world read. */}
   try{if(typeof loadRuntimeDiagnostics==="function")runtimeDiagnostics=loadRuntimeDiagnostics();}catch{/* Optional process status. */}
   send(200,{...data,telemetry,readChecks,...(runtimeDiagnostics?{runtimeDiagnostics}:{}),...(providerDiagnostics?{providerDiagnostics}:{}),...(snapshot.turnDiagnostics?{turnDiagnostics:snapshot.turnDiagnostics}:{})});
  }).catch(()=>send(503,{error:"unavailable"})).finally(()=>{clearTimeout(timer);inFlight.delete(userId);});
  return true;
 };
}
