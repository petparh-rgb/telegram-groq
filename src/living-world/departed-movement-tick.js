import {advanceLivePublicMovement} from "./live-executor.js";
import {citySimulationWindow,cityClockPending} from "../city-clock.js";
import {recordOperatorMovement} from "./operator-capture.js";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const validScope=ids=>Array.isArray(ids)&&ids.length<=100&&ids.every(key)&&new Set(ids).size===ids.length;
const same=(a,b)=>validScope(a)&&validScope(b)&&JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
export function hasScopedPendingJourney(world){
 return Object.values(world?.living_world_execution?.journeys||{}).some(trip=>key(trip?.participationStoryId));
}
// Invoked under the existing chat/world leases. Unknown state never becomes
// permission for the legacy simulator to overwrite an outstanding scoped trip.
export async function runDepartedMovementTick({worldId,storyId,initialRow,db,loadScope,canSimulate,loadRoster,realMs=Date.now(),expandedZones=false,telemetryEnabled=false}={}){
 const hold=hasScopedPendingJourney(initialRow?.world_state);
 const unchanged=()=>({handled:hold,committed:false});
 if(!key(worldId)||!key(storyId)||!initialRow||!(await canSimulate()))return unchanged();
 const rows=await db("bot_world_states",{world_id:"eq."+worldId,select:"world_id,world_state,last_simulated_at,updated_at",limit:"1"});
 const row=rows?.[0];
 if(!Array.isArray(rows)||rows.length!==1||String(row?.world_id)!==worldId||row.last_simulated_at!==initialRow.last_simulated_at||!row.updated_at)return unchanged();
 const state=row.world_state||{};
 const pending=hasScopedPendingJourney(state);
 const stop=()=>({handled:hold||pending,committed:false});
 const scope=await loadScope();
 if(!validScope(scope)||!scope.length)return stop();
 // Do not process a trip belonging to another active story under this lease.
 if(Object.values(state.living_world_execution?.journeys||{}).some(trip=>trip?.participationStoryId&&trip.participationStoryId!==storyId))return stop();
 const window=citySimulationWindow(state,Date.parse(row.last_simulated_at),realMs);
 if(cityClockPending(state)||state.pending_incoming_call)return stop();
 const roster=await loadRoster();
 const result=advanceLivePublicMovement({worldId,world:state,roster,cityMs:window.cityEnd,realMs,lastSimulatedAt:row.last_simulated_at,expandedZones,privateEgress:false,allowedActorIds:scope,participationStoryId:storyId});
 if(!result.changed)return {handled:hold||pending||scope.some(id=>Boolean(state.living_world_execution?.journeys?.[id])),committed:false};
 const confirmed=await loadScope();
 if(!(await canSimulate())||!same(scope,confirmed))return {handled:true,committed:false};
 const next=recordOperatorMovement({worldId,previous:state,world:result.world,realMs,enabled:telemetryEnabled});
 const saved=await db("bot_world_states",{world_id:"eq."+worldId,last_simulated_at:"eq."+row.last_simulated_at,updated_at:"eq."+row.updated_at},"PATCH",{world_state:next,updated_at:new Date(realMs).toISOString()});
 if(!Array.isArray(saved)||saved.length!==1||saved[0]?.world_state?.living_world_execution?.revision!==result.world.living_world_execution?.revision)throw Error("Departed resident movement commit not confirmed");
 return {handled:true,committed:true};
}
