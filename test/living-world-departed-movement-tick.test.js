import test from "node:test";
import assert from "node:assert/strict";
import {runDepartedMovementTick} from "../src/living-world/departed-movement-tick.js";
const t=Date.parse("2026-12-07T12:00:00Z"),iso=new Date(t).toISOString(),m=60000;
function fixture(){
 let row={world_id:"w",last_simulated_at:iso,updated_at:iso,world_state:{per_character:{a:{public_location_id:"cafe",public_location_at:iso,private_notes:"preserved"},b:{public_location_id:"cafe",public_location_at:iso}}}};
 let scope=["a"],writes=0,stale=false;
 const db=async(table,query,method="GET",body)=>{
  assert.equal(table,"bot_world_states");
  if(method==="GET")return [JSON.parse(JSON.stringify(row))];
  assert.equal(query.updated_at,"eq."+row.updated_at);
  assert.equal(query.last_simulated_at,"eq."+row.last_simulated_at);
  if(stale)return [];
  writes++;row=JSON.parse(JSON.stringify({...row,...body}));return [row];
 };
 return {options:(realMs)=>({worldId:"w",storyId:"s",initialRow:JSON.parse(JSON.stringify(row)),db,loadScope:async()=>scope,canSimulate:async()=>true,loadRoster:async()=>[{id:"a",name:"Алина",age:26},{id:"b",name:"Виктория",age:30}],realMs}),row:()=>row,writes:()=>writes,setScope:x=>scope=x,stale:()=>stale=true};
}
test("a persisted departure survives a simulated restart and arrives exactly once",async()=>{
 const f=fixture(),before=JSON.stringify(f.row().world_state.per_character.b);
 assert.deepEqual(await runDepartedMovementTick(f.options(t)),{handled:true,committed:true});
 assert.equal(f.row().world_state.living_world_execution.journeys.a.participationStoryId,"s");
 assert.deepEqual(await runDepartedMovementTick(f.options(t+2*m)),{handled:true,committed:false});
 assert.deepEqual(await runDepartedMovementTick(f.options(t+5*m)),{handled:true,committed:true});
 assert.equal(f.row().world_state.per_character.a.public_location_id,"center");
 assert.equal(f.row().world_state.per_character.a.private_notes,"preserved");
 assert.equal(JSON.stringify(f.row().world_state.per_character.b),before);
 assert.deepEqual(await runDepartedMovementTick({...f.options(t+6*m),loadScope:async()=>[]}),{handled:false,committed:false});
 assert.equal(f.writes(),2);
});
test("unknown scope or different story holds a durable in-flight trip",async()=>{
 const f=fixture();await runDepartedMovementTick(f.options(t));
 for(const scope of [null,[],["a","a"]]){
  f.setScope(scope);assert.deepEqual(await runDepartedMovementTick(f.options(t+5*m)),{handled:true,committed:false});
 }
 f.setScope(["a"]);assert.deepEqual(await runDepartedMovementTick({...f.options(t+5*m),storyId:"other"}),{handled:true,committed:false});
 assert.equal(f.writes(),1);
});
test("changed membership before commit or conflicting checkpoint never writes a guessed arrival",async()=>{
 const f=fixture();let reads=0;
 const options=f.options(t);
 assert.deepEqual(await runDepartedMovementTick({...options,loadScope:async()=>++reads===1?["a"]:[]}),{handled:true,committed:false});
 assert.equal(f.writes(),0);
 await runDepartedMovementTick(f.options(t));f.stale();
 await assert.rejects(runDepartedMovementTick(f.options(t+5*m)),/commit not confirmed/);
 assert.equal(f.writes(),1);
});
