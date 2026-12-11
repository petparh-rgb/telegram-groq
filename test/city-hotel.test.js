import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cityPlaceIdentity, CITY_LOCATIONS, HOTEL_LOBBY_ID, HOTEL_ROOM_ID,
  validateCityMove,
} from "../src/city-navigation.js";
import { isPrivateResidentRoom, mergeResidentPrivatePosition } from "../src/city-private-position.js";
import { normalizePublicLocation, isPublicMovementLocation, findPublicCityRoute } from "../src/city-world-location.js";
import { privateEncounterZone, PRIVATE_ENCOUNTER_ZONES } from "../src/sofia-private-encounters.js";

const at = new Date("2026-12-11T04:30:00Z");
test("one hotel is reached only via the business district and the room has its own identity", () => {
  assert.deepEqual(CITY_LOCATIONS.filter(x => x.id.startsWith("hotel")).map(x => x.id), [HOTEL_LOBBY_ID, HOTEL_ROOM_ID]);
  assert.equal(validateCityMove("office", HOTEL_LOBBY_ID, at)?.id, HOTEL_LOBBY_ID);
  assert.equal(validateCityMove(HOTEL_LOBBY_ID, "office", at)?.id, "office");
  assert.equal(validateCityMove("center", HOTEL_LOBBY_ID, at), null);
  const identity = cityPlaceIdentity(HOTEL_ROOM_ID);
  assert.equal(identity.locationId, HOTEL_ROOM_ID);
  assert.equal(identity.buildingId, HOTEL_LOBBY_ID);
  assert.equal(identity.roomId, HOTEL_ROOM_ID);
  assert.equal(identity.parentLocationId, HOTEL_LOBBY_ID);
  assert.equal(validateCityMove(HOTEL_ROOM_ID, HOTEL_LOBBY_ID, at)?.id, HOTEL_LOBBY_ID);
});
test("walking to a hotel is not proof of room entry or an encounter", () => {
  assert.equal(validateCityMove(HOTEL_LOBBY_ID, HOTEL_ROOM_ID, at), null);
  assert.equal(normalizePublicLocation(HOTEL_ROOM_ID), null);
  assert.equal(isPublicMovementLocation(HOTEL_ROOM_ID), false);
  assert.deepEqual(findPublicCityRoute("center", HOTEL_ROOM_ID), []);
  assert.equal(privateEncounterZone(HOTEL_ROOM_ID), "");
  assert.equal(privateEncounterZone(HOTEL_LOBBY_ID), "");
  assert.ok(!PRIVATE_ENCOUNTER_ZONES.some(x => x.id === HOTEL_ROOM_ID));
  assert.equal(isPrivateResidentRoom(HOTEL_ROOM_ID), false);
  assert.equal(mergeResidentPrivatePosition({}, {private_zone_id:HOTEL_ROOM_ID}, at.toISOString()).private_zone_id, null);
});
test("migration permits saving the lobby but never reserves or admits anyone to the room", () => {
  const script = readFileSync(new URL("../sql/city-hotel-lobby.sql", import.meta.url), "utf8");
  const sql = script.replace(/^--.*$/gm,"");
  assert.match(sql,/current_rule, 'hotel'/);
  assert.doesNotMatch(sql,/hotelroom/);
});

test("the navigation service persists a direct lobby transition and cannot write the guest room", async () => {
  const {createCityNavigation}=await import("../src/city-navigation.js");
  let location_id="center";
  const writes=[];
  const nav=createCityNavigation({
    db:async(_table,_params,verb,payload)=>{
      const world_id="fictional-world";
      if(verb==="POST"){
        location_id=payload.location_id;
        writes.push(location_id);
      }
      return [{world_id,location_id}];
    },
    resolveWorldId:async()=>"fictional-world",
    runExclusive:async(_world,fn)=>fn(),
    now:()=>at,
  });
  assert.equal((await nav.move("player",HOTEL_LOBBY_ID,{directFrom:"center"})).moved,true);
  assert.equal((await nav.move("player",HOTEL_ROOM_ID,{directFrom:HOTEL_LOBBY_ID})).moved,false);
  assert.deepEqual(writes,[HOTEL_LOBBY_ID]);
  assert.equal((await nav.move("player","office")).moved,true);
});
