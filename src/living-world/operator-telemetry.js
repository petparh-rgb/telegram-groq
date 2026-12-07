// Bounded operator-only telemetry. This is a pure reducer, not a persistence
// layer or a health probe. The caller must authorize and resolve the world,
// supply committed facts, and persist the returned state under the world lock.
// Never call it with prompts, private descriptions, raw exceptions or tokens.
export const OPERATOR_TELEMETRY_LIMIT=256;
export const OPERATOR_TELEMETRY_MAX_AGE_MS=7*24*3600000;
export const OPERATOR_HEALTH_FRESH_MS=15*60000;
const modules=new Set(["decision_engine","resident_planner","movement_executor","activity_journal","memory","relationships","phone","world_clock","checkpoints","world_simulator","ai_providers","supabase","railway"]);
const decisions=new Map([
 ["ready","planned"],["at_destination","no_action"],["idle","no_action"],
 ["occupied","blocked"],["on_call","blocked"],["unknown_position","blocked"],
 ["profile_unconfirmed","blocked"],["nonpublic_routine","blocked"],
 ["route_unavailable","blocked"],["goal_expires_before_arrival","blocked"],
 ["journey_blocked","blocked"],["in_transit","pending"],["unavailable","unknown"],
 ["depart","executed"],["arrive","executed"],["context_changed","cancelled"]
]);
const decisionSources=new Set(["resident_planner","movement_executor","decision_engine"]);
const errorCodes=new Set(["rate_limited","provider_unavailable","timeout","network_error","storage_unavailable","invalid_snapshot","stale_checkpoint","lock_conflict","write_failed","unexpected_error"]);
const healthCodes=new Set(["success","degraded","error","disabled","paused"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!["__proto__","constructor","prototype","__player__"].includes(v);
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const sequence=v=>Number.isSafeInteger(v)&&v>=0;
const attempt=v=>sequence(v)&&v<=1000;
const empty=worldId=>({version:1,worldId,events:[]});
function normalize(raw,now){
 if(!raw||!modules.has(raw.module)||!time(raw.realMs)||raw.realMs>now||
  !sequence(raw.sourceRevision)||!attempt(raw.attempt))return null;
 const common={kind:raw.kind,module:raw.module,realMs:raw.realMs,sourceRevision:raw.sourceRevision,attempt:raw.attempt};
 if(raw.kind==="decision"){
  if(!decisionSources.has(raw.module)||!key(raw.actorId)||!time(raw.cityMs)||!decisions.has(raw.code))return null;
  // A planner cannot claim an executed action. Only a committed executor or
  // committed decision source may emit a completion code.
  if((raw.module==="resident_planner"&&["depart","arrive","context_changed"].includes(raw.code))||
   (raw.module==="movement_executor"&&!["depart","arrive","context_changed","route_unavailable"].includes(raw.code)))return null;
  return {...common,actorId:raw.actorId,cityMs:raw.cityMs,code:raw.code,
   outcome:raw.module==="movement_executor"&&raw.code==="route_unavailable"?"cancelled":decisions.get(raw.code)};
 }
 if(raw.kind==="error"){
  if(!errorCodes.has(raw.code))return null;
  return {...common,code:raw.code};
 }
 if(raw.kind==="health"){
  if(!healthCodes.has(raw.code))return null;
  return {...common,code:raw.code};
 }
 return null;
}
// A stable source revision/attempt must identify an occurrence in its module.
// Retrying the same occurrence does not create another diagnostic event.
const identity=e=>JSON.stringify([e.kind,e.module,e.sourceRevision,e.attempt,e.actorId??null]);
function validate(state,worldId,now){
 if(state==null)return empty(worldId);
 if(state.version!==1||state.worldId!==worldId||!Array.isArray(state.events)||state.events.length>OPERATOR_TELEMETRY_LIMIT)return null;
 const out=[],seen=new Set();
 for(const raw of state.events){
  const e=normalize(raw,now);
  if(!e||seen.has(identity(e)))return null;
  seen.add(identity(e));out.push(e);
 }
 return {version:1,worldId,events:out};
}
const retained=(events,now)=>events.filter(e=>now-e.realMs<=OPERATOR_TELEMETRY_MAX_AGE_MS);
const ordered=(a,b)=>a.realMs-b.realMs||a.sourceRevision-b.sourceRevision||a.attempt-b.attempt||identity(a).localeCompare(identity(b));

export function appendOperatorTelemetry({worldId,state,event,now}={}){
 const fail=reason=>({changed:false,state,reason});
 if(!key(worldId)||!time(now))return fail("invalid_input");
 const existing=validate(state,worldId,now);
 if(!existing)return fail("invalid_state");
 const next=normalize(event,now);
 if(!next||now-next.realMs>OPERATOR_TELEMETRY_MAX_AGE_MS)return fail("invalid_event");
 const duplicate=existing.events.find(e=>identity(e)===identity(next));
 if(duplicate)return fail(JSON.stringify(duplicate)===JSON.stringify(next)?"duplicate":"identity_conflict");
 const events=[...retained(existing.events,now),next].sort(ordered).slice(-OPERATOR_TELEMETRY_LIMIT);
 if(!events.includes(next))return fail("outside_retention");
 return {changed:true,state:{version:1,worldId,events},reason:null};
}

export function readOperatorTelemetry({worldId,state,actorIds,now}={}){
 if(!key(worldId)||!time(now)||!Array.isArray(actorIds)||actorIds.length>100||!actorIds.every(key)||new Set(actorIds).size!==actorIds.length)return {status:"unavailable"};
 const existing=validate(state,worldId,now);
 if(!existing)return {status:"unavailable"};
 const ids=new Set(actorIds);
 const events=retained(existing.events,now).filter(e=>e.kind!=="decision"||ids.has(e.actorId)).sort(ordered).reverse();
 const observed=events.filter(e=>e.kind==="health"||e.kind==="error");
 const health=[...modules].map(module=>{
  const last=observed.find(e=>e.module===module);
  const lastSuccess=observed.find(e=>e.module===module&&e.kind==="health"&&e.code==="success");
  return {module,status:!last?"unknown":now-last.realMs>OPERATOR_HEALTH_FRESH_MS?"stale":last.kind==="error"?"error":last.code,
   lastObservedAt:last?.realMs??null,lastSuccessAt:lastSuccess?.realMs??null};
 });
 // A configured journal can be empty, but that is not proof of no failures.
 // Counts cover only retained records, not lifetime metrics.
 return {status:state==null?"not_recorded":"snapshot",completeHistory:false,retentionLimit:OPERATOR_TELEMETRY_LIMIT,
  retentionMs:OPERATOR_TELEMETRY_MAX_AGE_MS,decisions:events.filter(e=>e.kind==="decision"),
  errors:events.filter(e=>e.kind==="error"),health};
}
