// Optional instrumentation of facts committed by the existing world writer.
// These functions return a candidate state; they never perform database writes.
import {appendOperatorTelemetry} from "./operator-telemetry.js";
import {readLivePlanningSummary} from "./live-planning.js";
import {readPublicCheckpointSummary} from "./live-checkpoints.js";
const key="living_world_operator_telemetry";
function appendBatch(world,worldId,now,events,enabled){
 if(!enabled)return world;
 try{
  let state=world[key];
  for(const event of events){
   const result=appendOperatorTelemetry({worldId,state,event,now});
   if(result.changed)state=result.state;
   else if(result.reason!=="duplicate"&&result.reason!=="outside_retention")return world;
  }
  return state===world[key]?world:{...world,[key]:state};
 }catch{return world;}
}
function checkpointSignal(world,worldId,realMs){
 const s=readPublicCheckpointSummary(world,worldId);
 return s&&Date.parse(s.lastSavedAt)===realMs?{kind:"health",module:"checkpoints",realMs,sourceRevision:realMs,attempt:0,code:"success"}:null;
}
export function recordOperatorMovement({worldId,previous,world,realMs,enabled=false}){
 if(!enabled)return world;
 const prior=previous?.living_world_execution?.revision??0;
 const journal=world?.living_world_execution?.journal;
 if(!Number.isSafeInteger(prior)||journal!=null&&(!Array.isArray(journal)||journal.length>128))return world;
 const events=[];
 for(const e of journal??[]){
  if(e?.worldId!==worldId||!Number.isSafeInteger(e.revision)||e.revision<=prior)continue;
  const code=e.type==="cancel_journey"?e.reason:e.type;
  if(!["depart","arrive","context_changed","route_unavailable"].includes(code))continue;
  if(!Array.isArray(e.knownBy)||e.knownBy.length!==1||e.knownBy[0]!==e.actorId)continue;
  events.push({kind:"decision",module:"movement_executor",realMs:Date.parse(e.recordedAt),cityMs:e.cityMs,sourceRevision:e.revision,attempt:0,actorId:e.actorId,code});
 }
 if(events.length){
  events.push({kind:"health",module:"movement_executor",realMs,sourceRevision:world.living_world_execution.revision,attempt:0,code:"success"});
  events.push({kind:"health",module:"activity_journal",realMs,sourceRevision:realMs,attempt:0,code:"success"});
 }
 const checkpoint=checkpointSignal(world,worldId,realMs);
 if(checkpoint)events.push(checkpoint);
 return appendBatch(world,worldId,realMs,events,true);
}
export function recordOperatorPlanning({worldId,world,realMs,lastSimulatedAt,enabled=false}){
 if(!enabled)return world;
 const events=[{kind:"health",module:"world_simulator",realMs,sourceRevision:realMs,attempt:0,code:"success"}];
 const checkpoint=checkpointSignal(world,worldId,realMs);
 if(checkpoint)events.push(checkpoint);
 const report=world.living_world_plan;
 const summary=readLivePlanningSummary(report,{worldId,lastSimulatedAt,cityClock:world.city_clock,realMs,enabled:true});
 if(summary&&Array.isArray(report.plans)&&report.plans.length===summary.residents&&report.plans.length<=100){
  const actorIds=new Set();
  for(const p of report.plans){
   if(!p||actorIds.has(p.actorId))return world;
   actorIds.add(p.actorId);
   events.push({kind:"decision",module:"resident_planner",realMs,cityMs:report.cityMs,sourceRevision:realMs,attempt:0,actorId:p.actorId,code:p.status});
  }
  events.push({kind:"health",module:"resident_planner",realMs,sourceRevision:realMs,attempt:0,code:"success"});
 }
 return appendBatch(world,worldId,realMs,events,true);
}
export function recordOperatorGenerationFailure({worldId,world,realMs,error,enabled=false}){
 if(!enabled)return world;
 // Error messages and arbitrary codes never enter telemetry. This is a
 // failure of the simulator's generation stage, not of its DB commit.
 const status=error?.status;
 const code=status===429?"rate_limited":status===503?"provider_unavailable":status===408||status===504?"timeout":"unexpected_error";
 return appendBatch(world,worldId,realMs,[{kind:"error",module:"world_simulator",realMs,sourceRevision:realMs,attempt:0,code}],true);
}
