import test from "node:test";
import assert from "node:assert/strict";
import {projectLivingWorldOperator} from "../src/living-world/operator-projection.js";
import {advancePublicInvitations} from "../src/living-world/public-invitations-bridge.js";
const realMs=Date.parse("2026-12-07T08:30:00Z"),cityMs=realMs+3600000;
const stamp=new Date(realMs-60000).toISOString();
const roster=[{id:"a",name:"София",age:30},{id:"b",name:"Марк",age:32},{id:"c",name:"Роман",age:32}];
const event=(revision,actorId,type,extra={})=>({id:"lw-"+revision,worldId:"world1",actorId,type,cityMs:cityMs-60000,recordedAt:stamp,revision,knownBy:[actorId],...extra});
const createWorld=()=>({
 per_character:{a:{living_world_trip_id:"lw-1",private_memory:"DO_NOT_RETURN"},b:{public_location_id:"cafe",public_location_at:stamp,location:"DO_NOT_RETURN"},c:{public_location_id:"home",public_location_at:stamp}},
 living_world_execution:{version:1,revision:4,departures:2,arrivals:0,cancellations:1,lastCommittedAt:stamp,journeys:{a:{id:"lw-1",fromId:"center",toId:"cafe",departRealMs:realMs-60000,departCityMs:cityMs-60000,legacyCheckpoint:stamp,clockRevision:null}},journal:[
 event(1,"a","depart",{tripId:"lw-1",fromId:"center",toId:"cafe",secret:"DO_NOT_RETURN"}),
 event(2,"b","cancel_journey",{reason:"context_changed"}),
 event(3,"c","depart",{tripId:"lw-3",fromId:"home",toId:"cafe"}),
 event(4,"b","arrive",{worldId:"world2",tripId:"lw-3",locationId:"cafe"})
 ]},
 living_world_plan:{version:1,mode:"planning",worldId:"world1",sourceCheckpointAt:stamp,cityMs:cityMs-60000,clockRevision:null,residents:3,observed:2,planned:1,atDestination:1,plans:[
 {actorId:"a",status:"ready",fromId:"center",nextId:"cafe",destinationId:"cafe",estimatedArrivalAt:cityMs+60000,observedAt:stamp},
 {actorId:"b",status:"at_destination"},{actorId:"c",status:"unknown_position"}]}
});
function project(world=createWorld(),overrides={}){return projectLivingWorldOperator({worldId:"world1",world,roster,occupiedIds:[],realMs,cityMs,lastSimulatedAt:stamp,paused:false,planningEnabled:true,executionEnabled:true,...overrides});}
test("reads only confirmed public observations, current journeys and bounded history; never mutates snapshot",()=>{
 const world=createWorld(),before=structuredClone(world),result=project(world);
 assert.deepEqual(world,before);
 assert.equal(result.status,"snapshot");
 assert.deepEqual(result.summary,{residents:3,observed:1,inTransit:1,unknown:1});
 assert.equal(result.residents.find(p=>p.actorId==="a").trip.id,"lw-1");
 assert.equal(result.residents.find(p=>p.actorId==="c").locationId,null);
 assert.deepEqual(result.movement.items.map(e=>e.id),["lw-2","lw-1"]);
 assert.equal(result.movement.items[0].tripId,null);
 assert.equal(result.movement.items[0].reason,"context_changed");
 assert.equal(result.movement.completeHistory,false);
 assert.equal(result.errors.status,"unknown");
 assert.equal(result.errors.completeHistory,false);
 assert.ok(!JSON.stringify(result).includes("DO_NOT_RETURN"));
 assert.equal(result.planning.items[0].kind,"plan");
 assert.equal(result.planning.items[0].status,"ready");
});
test("rejects foreign world plans and unknown actors, does not invent reasons or link cancellation",()=>{
 const world=createWorld();
 world.living_world_plan.worldId="world2";
 world.living_world_execution.journal.push(event(4,"stranger","arrive",{tripId:"lw-3",locationId:"cafe"}));
 world.living_world_execution.journal[1].reason="DO_NOT_RETURN";
 const result=project(world);
 assert.equal(result.planning.status,"unknown");
 assert.equal(result.movement.items[0].reason,null);
 assert.equal(result.movement.items[0].tripId,null);
 assert.ok(!result.movement.items.some(e=>e.actorId==="stranger"));
 assert.ok(!JSON.stringify(result).includes("DO_NOT_RETURN"));
});
test("stale, occupied and paused states are not presented as current",()=>{
 const world=createWorld();
 assert.equal(project(world,{occupiedIds:["b"]}).residents[1].status,"unknown");
 const paused=project(world,{paused:true});
 assert.equal(paused.summary.unknown,3);
 assert.equal(paused.planning.status,"paused");
 const stale=project(world,{realMs:realMs+3*3600000});
 assert.equal(stale.summary.unknown,3);
 assert.equal(stale.planning.status,"unknown");
 assert.equal(project(world,{planningEnabled:false}).planning.status,"disabled");
});
test("rejects incomplete or duplicated trusted inputs and malformed plans",()=>{
 const world=createWorld();
 assert.equal(project(world,{occupiedIds:undefined}).status,"unavailable");
 assert.equal(project(world,{roster:[roster[0],roster[0]]}).status,"unavailable");
 world.living_world_plan.plans[1].actorId="a";
 assert.equal(project(world).planning.status,"unknown");
});
test("scales to 23 and 50 fictional residents, without asserting health from missing telemetry",()=>{
 for(const size of [23,50]){
  const residents=Array.from({length:size},(_,i)=>({id:"npc-"+i,name:"Житель "+i,age:30}));
  const result=project({}, {roster:residents});
  assert.equal(result.summary.residents,size);
  assert.equal(result.summary.unknown,size);
  assert.ok(result.modules.every(m=>m.status==="unknown"));
 }
});

test("disabled or superseded journeys and future plans are not current",()=>{
 const world=createWorld();
 assert.equal(project(world,{executionEnabled:false}).residents[0].status,"unknown");
 world.living_world_execution.journeys.a.legacyCheckpoint=new Date(realMs-120000).toISOString();
 assert.equal(project(world).residents[0].status,"unknown");
 world.living_world_plan.cityMs=cityMs+1;
 assert.equal(project(world).planning.status,"unknown");
});

test("public co-presence includes only scoped participants and does not reveal private events",()=>{
 const world=createWorld();
 const valid={id:"presence-good",worldId:"world1",type:"public_co_presence",locationId:"cafe",participantIds:["a","b"],knownBy:["a","b"],cityMs,recordedAt:stamp,description:"DO_NOT_RETURN"};
 world.living_world_presence={version:1,events:[valid,{...valid,id:"presence-other",worldId:"world2"},{...valid,id:"presence-private",locationId:"home"},{...valid,id:"presence-unconfirmed",knownBy:["a"]},{...valid,id:"presence-unknown",participantIds:["a","stranger"],knownBy:["a","stranger"]},valid]};
 const result=project(world);
 assert.deepEqual(result.presence.items,[{id:"presence-good",type:"public_co_presence",locationId:"cafe",participantIds:["a","b"],cityMs,recordedAt:stamp}]);
 assert.equal(result.presence.completeHistory,false);
 assert.ok(!JSON.stringify(result.presence).includes("DO_NOT_RETURN"));
});

test("resident diagnostics distinguish confirmed public positions and unavailable observations",()=>{
 const normal=project();
 assert.deepEqual(normal.residents.map(r=>r.availabilityReason),["in_transit","public_position_confirmed","position_unknown"]);
 assert.equal(project(createWorld(),{occupiedIds:["b"]}).residents[1].availabilityReason,"presence_unconfirmed");
 assert.equal(project(createWorld(),{paused:true}).residents[1].availabilityReason,"world_busy");
 assert.equal(project(createWorld(),{executionEnabled:false}).residents[0].availabilityReason,"journey_unconfirmed");
});
test("participation configuration is shown as configuration, not verified health",()=>{
 const result=project(createWorld(),{participationFlags:{participation_read:true,participation_write:false,participation_ui:"true",secret:"DO_NOT_RETURN"}});
 assert.deepEqual(result.modules.filter(m=>m.id.startsWith("participation_")),[{id:"participation_read",status:"configured"},{id:"participation_write",status:"disabled"}]);
 assert.ok(!JSON.stringify(result).includes("DO_NOT_RETURN"));
});

test("operator invitation projection exposes only validated public invitation metadata",()=>{
 const world=createWorld();
 const at=new Date(cityMs-3600000);
 const result=advancePublicInvitations({characters:roster,now:at,plans:[],proposals:[{host_id:"b",guest_id:"c",location_id:"cafe",activity:"coffee",starts_at:"2026-12-07T21:00:00.000Z",ends_at:"2026-12-07T22:00:00.000Z"}]});
 assert.equal(result.ledger.items.length,1);
 world.living_world_public_invitations=result.ledger;
 world.living_world_public_invitations.items[0].secret="DO_NOT_RETURN";
 const projected=project(world,{publicInvitationsEnabled:true}).invitations;
 assert.equal(projected.status,"snapshot_available");assert.equal(projected.items[0].decision,"pending");assert.equal(projected.items[0].hostId,"b");
 assert.ok(!JSON.stringify(projected).includes("DO_NOT_RETURN"));
 assert.equal(project(world).invitations.status,"disabled");
 assert.equal(project(createWorld(),{publicInvitationsEnabled:true}).invitations.status,"not_recorded");
 world.living_world_public_invitations.items[0].plan.location_id="home";
 assert.equal(project(world,{publicInvitationsEnabled:true}).invitations.status,"unavailable");
});

test("operator personal state uses recorded needs and bounded habit evidence, never private text or invented defaults",()=>{
 const world=createWorld();
 world.living_world_resident_needs={a:{version:1,updatedAt:cityMs-60000,rest:70,recreation:50,social:90,secret:"DO_NOT_RETURN"},b:{version:1,updatedAt:cityMs+1,rest:0,recreation:0,social:0}};
 world.per_character.a={...world.per_character.a,current_goal:"DO_NOT_RETURN",living_world_goal_source:"background",living_world_goal_changed_at:stamp,living_world_leisure_habits:{version:1,visits:[{locationId:"cafe",cityDay:"2026-12-06"},{locationId:"cafe",cityDay:"2026-12-07"},{locationId:"home",cityDay:"2026-12-07"}]}};
 world.living_world_execution.journal[0].needKind="rest";
 const result=project(world),a=result.residents[0].personalState,b=result.residents[1].personalState;
 assert.deepEqual(a.needs,{energy:30,rest:70,recreation:50,social:90,cityMs:cityMs-60000});
 assert.deepEqual(a.goal,{label:null,source:"background",changedAt:stamp});
 assert.deepEqual(a.habits,[{locationId:"cafe",days:2}]);
 assert.equal(b.needs,null);assert.equal(b.status,"unknown");
 assert.equal(result.movement.items.find(e=>e.id==="lw-1").needKind,"rest");
 assert.equal(project(world,{paused:true}).residents[0].personalState.status,"paused");
 assert.ok(!JSON.stringify(result).includes("DO_NOT_RETURN"));
});

test("resident history isolates exact actor IDs and separates server and game clocks",()=>{
 const world=createWorld();
 world.per_character.a.current_goal="DO_NOT_RETURN";world.per_character.a.living_world_goal_changed_at=stamp;world.per_character.a.living_world_goal_source="background";
 world.living_world_presence={version:1,events:[{id:"presence-good",worldId:"world1",type:"public_co_presence",locationId:"cafe",participantIds:["a","b"],knownBy:["a","b"],cityMs,recordedAt:stamp}]};
 const invitation=advancePublicInvitations({characters:roster,now:new Date(cityMs-3600000),plans:[],proposals:[{host_id:"b",guest_id:"c",location_id:"cafe",activity:"coffee",starts_at:"2026-12-07T21:00:00.000Z",ends_at:"2026-12-07T22:00:00.000Z"}]});
 world.living_world_public_invitations=invitation.ledger;
 const result=project(world,{publicInvitationsEnabled:true}),[a,b,c]=result.residents.map(r=>r.history);
 assert.deepEqual(a.server.map(e=>e.kind).sort(),["goal","movement","presence"]);
 assert.deepEqual(a.city,[]);
 assert.equal(b.city.length,1);assert.equal(c.city.length,1);assert.equal(c.server.length,0);
 assert.ok(b.server.every(e=>e.kind==="presence"||e.actorId==="b"));
 assert.ok(a.server.every(e=>e.kind!=="movement"||e.actorId==="a"));
 assert.equal(a.completeHistory,false);assert.ok(!JSON.stringify(result).includes("DO_NOT_RETURN"));
});
