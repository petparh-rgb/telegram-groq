import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {driverWorkObjective,observeDriverContact,driverContactMinutes} from "../src/living-world/sofia-driver-contact.js";
import {chooseSofiaRomanticOpening} from "../src/sofia-romantic-initiative.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";

const d="11111111-1234-1234-1234-111111111111",other="22222222-1234-1234-1234-222222222222";
const worldId="driver-time",t=Date.UTC(2026,11,11,12,35),m=60_000,iso=new Date(t).toISOString();
const roster=[{id:citySofiaId,name:"София",age:28,initiative:10},{id:d,name:"Михаил",age:36,
 citySchedule:{profile_key:"sofia-personal-driver",schedule_days:[1,2,3,4,5],schedule_start:9,schedule_end:17,schedule_location:"residential",schedule_activity:"Работает водителем"}}];
const cfg={worldId,roster,cityMs:t,realMs:t};
const state=()=>({per_character:{[d]:{public_location_id:"center",public_location_at:iso},[citySofiaId]:{public_location_id:"center",public_location_at:iso}}});

test("duty uses actual independent routes and later repeated verified co-presence, not a forecast",()=>{
 let world=state();
 assert.ok(driverWorkObjective({...cfg,world,actorId:citySofiaId}));
 assert.equal(observeDriverContact({...cfg,world}),world);
 for(let i=0;i<30;i+=5){
  const at={...cfg,cityMs:t+i*m,realMs:t+i*m};
  world=advanceLivePublicMovement({...at,world,expandedZones:true,onlyAppointmentDepart:true,lastSimulatedAt:iso}).world;
  world=observeDriverContact({...at,world});
 }
 assert.equal(world.living_world_execution.journal.filter(x=>x.type==="arrive"&&x.locationId==="residential").length,2);
 assert.equal(driverContactMinutes({...cfg,world,cityMs:t+30*m}),15);
 assert.equal(world.sofia_private_encounters,undefined);
 const alone=structuredClone(world);
 alone.living_world_sofia_driver_contact.records=[];
 assert.equal(driverContactMinutes({...cfg,world:alone,cityMs:t+30*m}),0);
 const characters=[...roster,{id:other,name:"Артём",age:35}];
 const relationships=[{character_id:citySofiaId,target_character_id:d,sexual_attraction:88},
  {character_id:d,target_character_id:citySofiaId,sexual_attraction:88},
  {character_id:citySofiaId,target_character_id:other,sexual_attraction:100},
  {character_id:other,target_character_id:citySofiaId,sexual_attraction:100}];
 const interest={characters,relationships,now:t,cooldownMs:1000,occupiedIds:[],preferDriver:true};
 assert.equal(chooseSofiaRomanticOpening(interest)?.other_id,other);
 assert.equal(chooseSofiaRomanticOpening({...interest,driverMinutes:15})?.other_id,d);
});
test("a clock skip does not turn an old observation into time together",()=>{
 const world=state();
 for(const actorId of [citySofiaId,d])world.per_character[actorId].public_location_id="residential";
 world.living_world_execution={journal:[citySofiaId,d].map((actorId,i)=>({actorId,type:"arrive",worldId,
  revision:i+1,id:"lw-"+(i+1),locationId:"residential",recordedAt:iso,knownBy:[actorId]}))};
 const started=observeDriverContact({...cfg,world});
 assert.ok(started.living_world_sofia_driver_contact.sample);
 const advanced={...started,city_clock:{revision:1,rate:4,cityAnchorMs:t+30*m,realAnchorMs:t+20*m}};
 const out=observeDriverContact({...cfg,world:advanced,cityMs:t+30*m,realMs:t+20*m});
 assert.equal(driverContactMinutes({...cfg,world:out,cityMs:t+30*m}),0);
});
