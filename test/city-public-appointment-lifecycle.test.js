import test from "node:test";
import assert from "node:assert/strict";
import {advancePublicInvitations} from "../src/living-world/public-invitations-bridge.js";
import {advancePublicAppointmentLifecycle,publicAppointmentTravelDue,publicAppointmentWorkDue,formatPublicAppointmentMemory} from "../src/living-world/public-appointment-lifecycle.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
import {observePublicPlanPresence} from "../src/living-world/live-activity.js";
const H=3600000,M=60000,base=Date.parse("2026-12-11T13:00:00Z");
const worldId="world";
const roster=[{id:"r1",name:"Влад",age:33},{id:"r2",name:"Мэр",age:42},{id:"r3",name:"Влад",age:31}];
const iso=at=>new Date(at).toISOString();
const tick=(world,at,options={})=>advancePublicAppointmentLifecycle({world,worldId,characters:roster,cityMs:at,realMs:at,...options});
function seeded(){
 for(let start=base+3*H;start<base+23*H;start+=30*M){
  const {ledger,plans}=advancePublicInvitations({now:new Date(base),characters:roster,proposals:[{
   host_id:"r1",guest_id:"r2",location_id:"cafe",activity:"coffee",starts_at:iso(start),ends_at:iso(start+H)
  }]});
  if(ledger.items[0]?.status==="pending")return {public_group_plans:plans,living_world_public_invitations:ledger,per_character:{}};
 }
 assert.fail("fixture must find two residents with a shared free hour");
}
test("a public appointment uses IDs through consent, arrival and observer-scoped memory",()=>{
 const initial=seeded();
 assert.equal(publicAppointmentWorkDue(initial,worldId,base),false);
 assert.equal(tick(initial,base+5*M),initial);
 const accepted=tick(initial,base+30*M);
 assert.equal(accepted.living_world_public_invitations.items[0].status,"accepted");
 assert.equal(accepted.public_group_plans.length,1);
 assert.equal(accepted.living_world_public_appointment_outcomes,undefined);
 const start=Date.parse(accepted.public_group_plans[0].starts_at),end=start+H;
 assert.equal(publicAppointmentTravelDue(accepted,roster,start-20*M),true);
 const positioned={...accepted,per_character:Object.fromEntries(roster.map(c=>[c.id,{public_location_id:"center",public_location_at:iso(start-M)}]))};
 const move=(world,at)=>advanceLivePublicMovement({world,worldId,roster,cityMs:at,realMs:at,lastSimulatedAt:iso(base),onlyAppointmentDepart:true});
 const moved=move(positioned,start);
 assert.deepEqual(Object.keys(moved.world.living_world_execution.journeys).sort(),["r1","r2"]);
 const arrived=move(moved.world,start+5*M);
 assert.equal(arrived.arrivals,2);
 const observed=observePublicPlanPresence({world:arrived.world,worldId,roster,cityMs:start+5*M,realMs:start+5*M});
 assert.equal(observed.observations,1);
 const result=tick(observed.world,end);
 assert.equal(result.living_world_public_appointment_outcomes.items[0].status,"met");
 const memory=actorId=>formatPublicAppointmentMemory({world:result,worldId,actorId,realMs:end,cityMs:end});
 assert.match(memory("r1"),/подтверждено/);
 assert.match(memory("r2"),/подтверждено/);
 assert.equal(memory("r3"),"");
 assert.equal(tick(result,end),result);
});
test("elapsed invitation is reoffered once; elapsed acceptance never invents attendance",()=>{
 const plan=seeded();
 const expiredAt=Date.parse(plan.living_world_public_invitations.items[0].plan.ends_at)+M;
 const elapsed=tick(plan,expiredAt);
 assert.deepEqual(elapsed.living_world_public_invitations.items.map(x=>x.status),["expired","pending"]);
 const next=elapsed.living_world_public_invitations.items[1];
 assert.deepEqual([next.hostId,next.guestId],["r1","r2"]);
 assert.deepEqual(tick(elapsed,Date.parse(next.plan.ends_at)+M).living_world_public_invitations.items.map(x=>x.status),["expired","expired"]);
 const skipped=tick(tick(plan,base+30*M),expiredAt);
 assert.equal(skipped.living_world_public_appointment_outcomes.items[0].status,"unconfirmed");
 const declined=tick({...plan,per_character:{r2:{current_mood:"устал"}}},base+30*M);
 assert.equal(declined.living_world_public_invitations.items[0].status,"declined");
 assert.deepEqual(declined.public_group_plans,[]);
});
