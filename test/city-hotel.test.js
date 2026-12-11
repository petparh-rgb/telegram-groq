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

import {advanceHotelBooking,commitHotelDecision,hotelDecisionContext,hotelRoomOccupant,projectSofiaHotelVisit} from "../src/living-world/hotel-booking.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
import {projectWorldLocation} from "../src/city-world-location.js";
const host="11111111-1234-1234-1234-111111111111",guest="22222222-1234-1234-1234-222222222222",id="33333333-1234-1234-1234-333333333333";
const worldId="hotel-test",m=60000,t=Date.parse("2026-12-11T19:00:00Z");
const roster=[{id:host,name:"София",age:28},{id:guest,name:"Влад",age:31}];
const initial=()=>({per_character:Object.fromEntries([host,guest].map(a=>[a,{public_location_id:"office",public_location_at:new Date(t).toISOString()}]))});
const decision=(world,cityMs)=>hotelDecisionContext({world,worldId,opening:{initiator_id:host,other_id:guest},roster,cityMs});
const commit=(world,cityMs,action,actor_id,target_id,context=decision(world,cityMs))=>commitHotelDecision({world,worldId,context,proposal:{action,actor_id,target_id},roster,realMs:t,cityMs,newId:()=>id});
test("guest decides later; refusal and stale decisions never grant access",()=>{
 const seed=initial(), pending=commit(seed,t,"propose",host,guest);
 assert.equal(pending.living_world_hotel_booking.status,"pending");
 assert.equal(decision(pending,t),null);
 assert.equal(commit(pending,t+15*m,"accept",host,id),pending);
 assert.equal(commit(pending,t+15*m,"accept",guest,"wrong"),pending);
 const refused=commit(pending,t+15*m,"decline",guest,id);
 assert.equal(refused.living_world_hotel_booking.status,"declined");
 assert.equal(commit(refused,t+20*m,"accept",guest,id,decision(pending,t+15*m)),refused);
 assert.equal(refused.per_character,seed.per_character);
});
test("accepted booking uses actual routes before private check-in and exits after elapsed time",()=>{
 const pending=commit(initial(),t,"propose",host,guest), accepted=commit(pending,t+15*m,"accept",guest,id);
 assert.equal(advanceHotelBooking({world:accepted,worldId,roster,cityMs:t+20*m,realMs:t+m}),accepted);
 assert.deepEqual(projectSofiaHotelVisit({world:accepted,worldId,roster,sofiaId:host,cityMs:t+20*m}),[]);
 let world=JSON.parse(JSON.stringify(accepted)), enteredAt=null;
 for(let i=15;i<=60;i+=5){
  const cityMs=t+i*m,realMs=t+(i/4)*m;
  world=advanceLivePublicMovement({world,worldId,roster,cityMs,realMs,lastSimulatedAt:new Date(t).toISOString(),expandedZones:true,onlyAppointmentDepart:true}).world;
  world=advanceHotelBooking({world,worldId,roster,cityMs,realMs});
  if(world.living_world_hotel_booking.status==="occupied"){enteredAt=cityMs;break;}
 }
 assert.ok(enteredAt,"both residents should actually reach the lobby");
 assert.equal(world.living_world_execution.journal.filter(e=>e.type==="arrive"&&e.locationId==="hotel").length,2);
 for(const a of [host,guest]){
  assert.equal(hotelRoomOccupant(world,a),true);
  assert.equal(projectWorldLocation({world_state:world},a,new Date(t+16*m)),null);
 }
 assert.equal(world.public_group_plans,undefined);
 assert.equal(world.sofia_private_encounters,undefined);
 const [event]=projectSofiaHotelVisit({world,worldId,roster,sofiaId:host,cityMs:enteredAt});
 assert.deepEqual(event.partners,["Влад"]);
 assert.equal(event.intimacyConfirmed,false);
 const out=advanceHotelBooking({world,worldId,roster,cityMs:enteredAt+60*m,realMs:t+30*m});
 assert.equal(out.living_world_hotel_booking.status,"checked_out");
 for(const a of [host,guest])assert.equal(out.per_character[a].public_location_id,"hotel");
});
test("jumping past a booking expires it without inventing a visit",()=>{
 const pending=commit(initial(),t,"propose",host,guest), accepted=commit(pending,t+15*m,"accept",guest,id);
 const advanced=advanceHotelBooking({world:accepted,worldId,roster,cityMs:t+720*m,realMs:t+m});
 assert.equal(advanced.living_world_hotel_booking.status,"expired");
 assert.equal(advanced.per_character,accepted.per_character);
 assert.equal(advanced.sofia_private_encounters,undefined);
});

test("Sofia can quietly send the first invitation without narrative generation; it is not acceptance",async()=>{
 const {advanceSofiaHotelInitiative}=await import("../src/living-world/hotel-booking.js");
 const people=roster.map(p=>({...p,initiative:8}));
 const links=[{character_id:host,target_character_id:guest,sexual_attraction:84},
  {character_id:guest,target_character_id:host,sexual_attraction:76}];
 const seed={...initial(),sofia_mode:"free_cuckold"};
 const args={world:seed,worldId,sofiaId:host,roster:people,relationships:links,cityMs:t,realMs:t,newId:()=>id};
 const pending=advanceSofiaHotelInitiative(args);
 assert.equal(pending.living_world_hotel_booking?.hostId,host);
 assert.equal(pending.living_world_hotel_booking?.status,"pending");
 assert.equal(pending.per_character,seed.per_character);
 assert.equal(advanceSofiaHotelInitiative({...args,world:pending}),pending);
 const closed={...seed,sofia_mode:"mistress_slave"};
 assert.equal(advanceSofiaHotelInitiative({...args,world:closed}),closed);
 assert.equal(advanceSofiaHotelInitiative({...args,relationships:links.slice(0,1)}),seed);
 assert.equal(advanceSofiaHotelInitiative({...args,cityMs:t+5*60*m}),seed);
});
