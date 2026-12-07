import test from "node:test";
import assert from "node:assert/strict";
import {initializeResidentOrigins} from "../src/living-world/resident-origins.js";
const realMs=Date.parse("2026-12-07T01:00:00Z"),cityMs=Date.parse("2026-12-11T17:30:00Z");
const roster=[{id:"a",name:"Артём",age:30},{id:"b",name:"София",age:27},{id:"c",name:"Мария",age:24},{id:"d",name:"Роман",age:32},{id:"e",name:"Виктория",age:29},{id:"f",name:"Макс",age:35}];
const world={per_character:{a:{current_goal:"existing"},b:{shared_home_at:new Date(realMs).toISOString()},c:{private_zone_id:"some_zone"},d:{public_location_id:"park",public_location_at:new Date(realMs-3000).toISOString()},e:{},f:{}},living_world_execution:{journeys:{},journal:[]},unrelated:{keep:true}};
const args={worldId:"w1",world,roster,realMs,cityMs,enabled:true};
test("origins initialize only eligible residents without replacing existing state or adding arrivals",()=>{
 const before=structuredClone(world),result=initializeResidentOrigins(args);
 assert.equal(result.changed,true);assert.equal(result.initialized,2);
 assert.equal(result.world.per_character.a.public_location_id,"office");
 assert.equal(result.world.per_character.a.current_goal,"existing");
 for(const id of ["b","c","d","f"])assert.deepEqual(result.world.per_character[id],world.per_character[id]);
 assert.deepEqual(result.world.living_world_execution,world.living_world_execution);
 assert.deepEqual(result.world.unrelated,world.unrelated);
 assert.deepEqual(world,before);
 assert.equal(result.world.living_world_resident_origins.entries[0].source,"author_initialization");
 assert.equal(result.world.per_character.a.public_location_at,new Date(realMs).toISOString());
});
test("initialization is opt-in and never repeats after a location becomes unknown",()=>{
 assert.equal(initializeResidentOrigins({...args,enabled:false}).world,world);
 const first=initializeResidentOrigins(args).world;
 first.per_character.a.public_location_id=null;
 assert.equal(initializeResidentOrigins({...args,world:first}).changed,false);
});
test("initialization is blocked for pending calls, clock skips and in-progress journeys",()=>{
 for(const patch of [{pending_incoming_call:{id:"x"}},{city_clock:{rate:4,revision:1,cityAnchorMs:cityMs,realAnchorMs:realMs},city_clock_processed_revision:0},{living_world_execution:{journeys:{a:{id:"lw-1"}}}}]){
  const state={...world,...patch};
  assert.equal(initializeResidentOrigins({...args,world:state}).changed,false);
 }
});
test("21 residents can receive a bounded unique initial point without setting private locations",()=>{
 const people=Array.from({length:21},(_,i)=>({id:"r"+i,name:"Житель "+i,age:30}));
 const state={per_character:{}};
 const result=initializeResidentOrigins({...args,world:state,roster:people});
 assert.equal(result.initialized,21);
 assert.equal(new Set(result.world.living_world_resident_origins.entries.map(e=>e.actorId)).size,21);
 assert.ok(Object.values(result.world.per_character).every(p=>p.public_location_id==="residential"));
});
