import test from "node:test";
import assert from "node:assert/strict";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
import {isPostShowerPosition,readPostShowerSceneAvailability,showerAngles} from "../src/city-shower-scene.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {resolveCitySceneOutfits} from "../src/city-scene-outfits.js";
import {getCityLocation} from "../src/city-navigation.js";
const min=60_000;
const t=Date.parse("2026-12-10T06:10:00Z");
const base={worldId:"test",expandedZones:true,cityMs:t,realMs:t,lastSimulatedAt:new Date(t-5*min).toISOString(),
 roster:[{id:citySofiaId,name:"София",age:30}]};
const initial={per_character:{[citySofiaId]:{private_zone_id:"homekitchen",private_zone_at:new Date(t).toISOString()}}};
test("the scene unlocks five game minutes after a real shower arrival",async()=>{
 const depart=advanceLivePublicMovement({...base,world:initial});
 assert.equal(depart.departures,1);
 assert.equal(isPostShowerPosition(depart.world,t+10*min),false);
 const arrived=advanceLivePublicMovement({...base,world:depart.world,realMs:t+10*min,cityMs:t+10*min});
 const person=arrived.world.per_character[citySofiaId];
 assert.equal(person.private_zone_id,"homebathroom");
 assert.equal(isPostShowerPosition(arrived.world,t+14*min),false);
 assert.equal(isPostShowerPosition(arrived.world,t+15*min),true);
 assert.equal(isPostShowerPosition(arrived.world,t+55*min),false);
 assert.doesNotMatch(JSON.stringify(arrived.world.living_world_execution.journal),/shower|homebathroom|душ/u);
 const store=(room,world=arrived.world)=>async table=>table==="bot_city_positions"?
  [{world_id:"test",location_id:room}]:[{world_id:"test",world_state:world}];
 assert.equal(await readPostShowerSceneAvailability({db:store("homebathroom"),worldId:"test",now:t+15*min}),true);
 assert.equal(await readPostShowerSceneAvailability({db:store("homehall"),worldId:"test",now:t+15*min}),false);
 const restroom={per_character:{[citySofiaId]:{...person,current_activity:"Ненадолго зашла в туалет"}}};
 assert.equal(await readPostShowerSceneAvailability({db:store("homebathroom",restroom),worldId:"test",now:t+15*min}),false);
});

test("all verified after-shower angles represent one towel outfit",async()=>{
 const ids=[];
 for(const composition of Object.keys(showerAngles)){
  const location=getCityLocation("homebathroom");
  const view={locationId:location.id,composition,people:[]};
  const characters=[{id:citySofiaId,name:"София"}];
  assert.equal(await resolveCitySceneOutfits({location,view,characters,hasComposition:async()=>false}),null);
  const facts=await resolveCitySceneOutfits({location,view,characters,hasComposition:async()=>true});
  assert.equal(facts[0].label,"Короткое белое банное полотенце");
  ids.push(facts[0].outfitId);
 }
 assert.equal(new Set(ids).size,1);
});
