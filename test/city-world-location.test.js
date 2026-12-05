import test from "node:test";
import assert from "node:assert/strict";
import {projectWorldLocation,normalizePublicLocation,sanitizeWorldLocation} from "../src/city-world-location.js";
test("public simulated location expires independently of global checkpoint and is not inferred",()=>{
 const now=new Date("2026-12-06T10:00:00Z");
 const state={last_simulated_at:now.toISOString(),world_state:{per_character:{a:{public_location_id:"cafe",public_location_at:"2026-12-06T09:00:00Z"},b:{public_location_id:"park",public_location_at:"2026-12-06T07:00:00Z"},c:{location:"Кафе"},d:{public_location_id:"home",public_location_at:now.toISOString()}}}};
 assert.deepEqual(projectWorldLocation(state,"a",now),{locationId:"cafe",observedAt:"2026-12-06T09:00:00.000Z"});
 for(const id of ["b","c","d","missing"])assert.equal(projectWorldLocation(state,id,now),null);
 assert.equal(projectWorldLocation(state,"a",now,true),null);
 assert.equal(normalizePublicLocation("Кафе"),null);
 assert.equal(sanitizeWorldLocation({locationId:"cafe",observedAt:"2026-12-07T10:00:00Z"},now),null);
});
