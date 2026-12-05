import test from "node:test";
import assert from "node:assert/strict";
import {projectWorldLocation,normalizePublicLocation,sanitizeWorldLocation,findPublicCityRoute,updatePublicMovement,projectPublicMovement,sanitizePublicMovement} from "../src/city-world-location.js";
test("public simulated location expires independently of global checkpoint and is not inferred",()=>{
 const now=new Date("2026-12-06T10:00:00Z");
 const state={last_simulated_at:now.toISOString(),world_state:{per_character:{a:{public_location_id:"cafe",public_location_at:"2026-12-06T09:00:00Z"},b:{public_location_id:"park",public_location_at:"2026-12-06T07:00:00Z"},c:{location:"Кафе"},d:{public_location_id:"home",public_location_at:now.toISOString()}}}};
 assert.deepEqual(projectWorldLocation(state,"a",now),{locationId:"cafe",observedAt:"2026-12-06T09:00:00.000Z"});
 for(const id of ["b","c","d","missing"])assert.equal(projectWorldLocation(state,id,now),null);
 assert.equal(projectWorldLocation(state,"a",now,true),null);
 assert.equal(normalizePublicLocation("Кафе"),null);
 assert.equal(sanitizeWorldLocation({locationId:"cafe",observedAt:"2026-12-07T10:00:00Z"},now),null);
});

test("public location changes keep endpoints separate from the possible route",()=>{
 const at="2026-12-06T10:00:00Z",now=new Date(at);
 const prior={public_location_id:"cafe",public_location_at:"2026-12-06T08:00:00Z"};
 assert.deepEqual(findPublicCityRoute("cafe","gym"),["cafe","center","mall","gym"]);
 assert.deepEqual(findPublicCityRoute("home","cafe"),[]);
 const move=updatePublicMovement(prior,"gym",at,true);
 assert.equal(move.fromId,"cafe");assert.equal(move.toId,"gym");
 assert.deepEqual(move.possibleRoute,["cafe","center","mall","gym"]);
 assert.equal(updatePublicMovement(prior,"home",at,true),null);
 assert.equal(updatePublicMovement(prior,"gym","2026-12-06T15:00:00Z",true),null);
 assert.equal(updatePublicMovement(prior,"gym",at,false),null);
 const state={world_state:{per_character:{a:{public_location_id:"gym",public_location_at:at,public_movement:move}}}};
 assert.deepEqual(projectPublicMovement(state,"a",now),move);
 assert.equal(projectPublicMovement(state,"a",now,true),null);
 assert.equal(projectPublicMovement(state,"a",new Date("2026-12-06T13:00:00Z")),null);
 assert.equal(sanitizePublicMovement({...move,fromId:"home"},now),null);
 assert.equal(sanitizePublicMovement({...move,toAt:"2026-12-07T10:00:00Z"},now),null);
 assert.deepEqual(sanitizePublicMovement({...move,possibleRoute:["home"]},now).possibleRoute,["cafe","center","mall","gym"]);
});
