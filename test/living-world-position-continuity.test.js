import test from "node:test";
import assert from "node:assert/strict";
import {mergeResidentPublicPosition,readResidentMovementAnchor,readLastKnownPublicPosition,projectWorldLocation,backfillResidentPublicAnchors} from "../src/city-world-location.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
import {projectLivingWorldOperator} from "../src/living-world/operator-projection.js";
const t=Date.parse("2026-12-07T10:00:00Z"),later=t+3*3600000,at=new Date(t).toISOString(),laterAt=new Date(later).toISOString();
const point={locationId:"cafe",observedAt:at};
const initial={public_location_id:"cafe",public_location_at:at,current_goal:"work"};
const resident={id:"a",name:"Алина",age:26};
test("an omitted or explicitly unchanged location retains original point and timestamp beyond TTL",()=>{
 for(const update of [undefined,{position_unchanged:true,public_location_id:"",location:"Кафе"}]){
  const merged={...initial,...mergeResidentPublicPosition(initial,update,laterAt)};
  const world={per_character:{a:merged}};
  assert.deepEqual(merged.living_world_last_public_position,point);
  assert.equal(merged.public_location_at,at);
  assert.equal(projectWorldLocation({world_state:world},"a",new Date(later)),null);
  assert.deepEqual(readResidentMovementAnchor(world,"a",new Date(later)),point);
 }
});
test("explicit unknown, home or private transition retains only historical public point",()=>{
 for(const update of [{public_location_id:""},{location:"Дом",position_unchanged:true},{private_zone_id:"homeliving",position_unchanged:true}]){
  const merged={...initial,...mergeResidentPublicPosition(initial,update,laterAt)};
  assert.equal(merged.public_location_id,null);
  assert.equal(merged.public_location_at,null);
  assert.deepEqual(readLastKnownPublicPosition(merged,new Date(later)),point);
  assert.equal(readResidentMovementAnchor({per_character:{a:merged}},"a",new Date(later)),null);
 }
});
test("a new validated location advances durable anchor; future or private history is rejected",()=>{
 const merged=mergeResidentPublicPosition(initial,{public_location_id:"park"},laterAt);
 assert.deepEqual(merged.living_world_last_public_position,{locationId:"park",observedAt:laterAt});
 assert.equal(readLastKnownPublicPosition({living_world_last_public_position:{locationId:"home",observedAt:at}},new Date(later)),null);
 assert.equal(readLastKnownPublicPosition({living_world_last_public_position:{locationId:"park",observedAt:laterAt}},new Date(t)),null);
});
test("durable stale anchors support real movement while cancellation does not resurrect presence",()=>{
 const world={per_character:{a:{...initial,living_world_last_public_position:point}}};
 const args={worldId:"w",world,roster:[resident],realMs:later,cityMs:Date.parse("2026-12-07T12:00:00Z"),lastSimulatedAt:laterAt};
 const departure=advanceLivePublicMovement(args);
 assert.equal(departure.departures,1);
 assert.deepEqual(departure.world.per_character.a.living_world_last_public_position,point);
 const cancelled=advanceLivePublicMovement({...args,world:departure.world,realMs:later+600000,cityMs:args.cityMs+600000,lastSimulatedAt:new Date(later+60000).toISOString()});
 assert.equal(cancelled.cancellations,1);
 assert.equal(cancelled.world.per_character.a.public_location_id,null);
 assert.deepEqual(cancelled.world.per_character.a.living_world_last_public_position,point);
 assert.equal(readResidentMovementAnchor(cancelled.world,"a",new Date(later+600000)),null);
});
test("operator history remains available without exposing private position or treating it as present",()=>{
 const world={per_character:{a:{public_location_id:null,private_zone_id:"homeliving",living_world_last_public_position:point}}};
 const result=projectLivingWorldOperator({worldId:"w",world,roster:[resident],occupiedIds:[],realMs:later,cityMs:later,lastSimulatedAt:laterAt,paused:false,planningEnabled:true,executionEnabled:true});
 assert.equal(result.residents[0].status,"unknown");
 assert.equal(result.residents[0].locationId,null);
 assert.deepEqual(result.residents[0].lastKnownPublicPosition,point);
 assert.ok(!JSON.stringify(result).includes("homeliving"));
});

test("backfill existing residents without creating new current positions or resetting timestamps",()=>{
 const world={per_character:{a:{...initial},b:{public_location_id:null,public_location_at:null}},living_world_resident_origins:{version:1,worldId:"w",initializedAt:at,entries:[{actorId:"b",locationId:"park",source:"author_initialization"}]}};
 const args={worldId:"w",world,roster:[resident,{id:"b",name:"Марк",age:31}],realMs:later};
 const result=backfillResidentPublicAnchors(args);
 assert.equal(result.count,2);
 assert.deepEqual(result.world.per_character.a.living_world_last_public_position,point);
 assert.equal(result.world.per_character.a.public_location_at,at);
 assert.deepEqual(result.world.per_character.b.living_world_last_public_position,{locationId:"park",observedAt:at});
 assert.equal(result.world.per_character.b.public_location_id,null);
 assert.equal(readResidentMovementAnchor(result.world,"b",new Date(later)),null);
 assert.equal(backfillResidentPublicAnchors({...args,world:result.world}).changed,false);
 assert.equal(world.per_character.a.living_world_last_public_position,undefined);
});
test("occupied residents keep their location and stale anchors do not prove presence",()=>{
 const merged=mergeResidentPublicPosition(initial,{public_location_id:"park"},laterAt,{occupied:true});
 assert.equal(merged.public_location_id,"cafe");
 assert.equal(merged.public_location_at,at);
 assert.deepEqual(merged.living_world_last_public_position,point);
});

test("public projection rejects conflicting private, home and transit markers",()=>{
 for(const marker of [{private_zone_id:"homeliving"},{shared_home_at:at},{living_world_trip_id:"lw-1"}]){
  const world={per_character:{a:{...initial,...marker}}};
  assert.equal(projectWorldLocation({world_state:world},"a",new Date(t)),null);
  assert.equal(readResidentMovementAnchor(world,"a",new Date(t)),null);
  assert.deepEqual(readLastKnownPublicPosition(world.per_character.a,new Date(t)),point);
 }
});
