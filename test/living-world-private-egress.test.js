import test from "node:test";
import assert from "node:assert/strict";
import {advanceLivePublicMovement,isLiveResidentInTransit} from "../src/living-world/live-executor.js";
import {findPrivateExitPath,validPrivateExitPath,readPrivateExitOrigin} from "../src/living-world/private-egress.js";
import {projectLivingWorldOperator} from "../src/living-world/operator-projection.js";
const t=Date.parse("2026-12-07T12:00:00Z"),m=60000,iso=new Date(t).toISOString();
const profile={id:"a",name:"София",age:27};
const seed=()=>({worldId:"w",world:{per_character:{a:{private_zone_id:"homehall",private_zone_at:iso,private_notes:"preserve"}}},roster:[profile],cityMs:t,realMs:t,lastSimulatedAt:iso,expandedZones:true,privateEgress:true});
test("private exit follows connected edges and reaches the public district only after sufficient time",()=>{
 const a=seed(),d=advanceLivePublicMovement(a);
 assert.equal(d.departures,1);
 assert.deepEqual(d.world.living_world_execution.journeys.a.privateExitPath,["homehall","home","residential"]);
 assert.equal(d.world.per_character.a.private_zone_id,null);
 assert.equal(isLiveResidentInTransit(d.world,"a"),true);
 const early=advanceLivePublicMovement({...a,world:d.world,cityMs:t+9*m,realMs:t+m});
 assert.equal(early.changed,false);
 const arrival=advanceLivePublicMovement({...a,world:d.world,cityMs:t+10*m,realMs:t+2*m});
 assert.equal(arrival.arrivals,1);
 assert.equal(arrival.world.per_character.a.public_location_id,"residential");
 assert.equal(arrival.world.per_character.a.private_notes,"preserve");
 assert.equal(arrival.world.per_character.a.public_movement,null);
 assert.ok(!JSON.stringify(arrival.world.living_world_execution.journal).includes("home"));
});
test("shared home exits into the public district only for a confirmed resident",()=>{
 const a=seed(),world={per_character:{a:{shared_home_at:iso,shared_home_morning:true}}};
 const d=advanceLivePublicMovement({...a,world});
 assert.equal(d.departures,1);
 assert.equal(d.world.per_character.a.shared_home_at,null);
 assert.deepEqual(d.world.living_world_execution.journeys.a.privateExitPath,["home","residential"]);
 assert.equal(readPrivateExitOrigin(world.per_character.a,{name:"Анна"},t),null);
 const morning=advanceLivePublicMovement({...a,world,cityMs:Date.parse("2026-12-07T08:00:00Z")});
 assert.equal(morning.departures,1);
 assert.equal(morning.world.living_world_execution.journeys.a.privateExitPath,undefined);
 assert.deepEqual(morning.world.living_world_execution.journeys.a.householdPath,["home","homebalcony"]);
});
test("disabled egress, stale room observation and malformed or private destination fail closed",()=>{
 const a=seed();
 assert.equal(advanceLivePublicMovement({...a,privateEgress:false}).changed,false);
 assert.equal(advanceLivePublicMovement({...a,realMs:t+7200001}).changed,false);
 assert.deepEqual(findPrivateExitPath("homehall","homekitchen",t),[]);
 assert.equal(validPrivateExitPath(["homehall","residential"],"homehall","residential",t,t+10*m),false);
 assert.equal(validPrivateExitPath(["homehall","home","residential"],"homehall","residential",t,t+5*m),false);
});
test("a conflicting later checkpoint cancels egress and never fabricates arrival",()=>{
 const a=seed(),d=advanceLivePublicMovement(a);
 const changed={...d.world,per_character:{a:{...d.world.per_character.a,private_zone_id:"officemeeting",private_zone_at:iso,location:"Переговорная"}}};
 const c=advanceLivePublicMovement({...a,world:changed,cityMs:t+10*m,realMs:t+2*m});
 assert.equal(c.cancellations,1);assert.equal(c.arrivals,0);
 assert.equal(c.world.per_character.a.private_zone_id,"officemeeting");
 assert.equal(c.world.per_character.a.location,"Переговорная");
});
test("operator never publishes the private exit route",()=>{
 const a=seed(),d=advanceLivePublicMovement(a);
 const result=projectLivingWorldOperator({...a,world:d.world,occupiedIds:[],paused:false,planningEnabled:true,executionEnabled:true});
 assert.ok(!JSON.stringify(result).includes("homehall"));
 assert.ok(!JSON.stringify(result).includes("privateExitPath"));
});
