import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {advancePublicInvitations} from "../src/living-world/public-invitations-bridge.js";
import {advanceLiveAppointmentTick,CITY_APPOINTMENT_POLL_MS} from "../src/living-world/live-appointment-tick.js";

const M=60_000,worldId="appointment-test",start=Date.parse("2026-12-21T18:00:00Z");
const base=start-40*M,iso=ms=>new Date(ms).toISOString();
const people=[{id:"alina",name:"Алина",age:26},{id:citySofiaId,name:"София",age:28}];
const roster=people.map(c=>({...c,cityAddresses:cityResidentAddresses(worldId,c)}));
function seed(){
 const invitation=advancePublicInvitations({now:new Date(start-4*60*M),characters:roster,proposals:[
  {host_id:"alina",guest_id:citySofiaId,location_id:"gym",activity:"workout",starts_at:iso(start),ends_at:iso(start+120*M)}
 ]});
 const accepted=advancePublicInvitations({ledger:invitation.ledger,plans:invitation.plans,now:new Date(start-2*60*M),characters:roster,
  responses:[{invitation_id:invitation.ledger.items[0].id,actor_id:citySofiaId,decision:"accept"}]});
 assert.equal(accepted.ledger.items[0].status,"accepted");
 return {city_clock:{rate:12,revision:0,realAnchorMs:base,cityAnchorMs:base},
  living_world_public_invitations:accepted.ledger,public_group_plans:accepted.plans,
  per_character:{alina:{public_location_id:"center",public_location_at:iso(base)},
   [citySofiaId]:{location:"Дома",shared_home_at:iso(base)}}};
}
const step=(world,realMs)=>advanceLiveAppointmentTick({world,worldId,roster,realMs,lastSimulatedAt:iso(base),expandedZones:true,privateEgress:true});

test("accepted gym plan at ×12 routes both participants from confirmed positions and resolves once",()=>{
 const world=seed(),snapshot=structuredClone(world);
 let next=world;
 for(let now=base;now<=base+14*M;now+=CITY_APPOINTMENT_POLL_MS)next=step(next,now);
 assert.deepEqual(world,snapshot);
 const journal=next.living_world_execution.journal;
 for(const {id} of people)assert.ok(journal.some(e=>e.type==="arrive"&&e.actorId===id&&e.locationId==="gym"));
 const fromHome=journal.find(e=>e.actorId===citySofiaId&&e.type==="depart");
 assert.equal(fromHome.restrictedOrigin,true);
 assert.equal(fromHome.fromId,undefined);
 assert.ok(next.living_world_presence.events.some(e=>e.type==="public_co_presence"&&e.cityMs>=start&&e.cityMs<start+120*M));
 assert.deepEqual(next.living_world_public_appointment_outcomes.items.map(a=>a.status),["met"]);
});

test("no attendance is created when a pause or outage skips the whole appointment",()=>{
 const world=seed(),late=base+15*M;
 const frozen={...world,city_clock:{...world.city_clock,paused:true}};
 assert.equal(step(frozen,late),frozen);
 const resumed=step(world,late);
 assert.equal(resumed.living_world_presence,undefined);
 assert.deepEqual(resumed.living_world_public_appointment_outcomes.items.map(a=>a.status),["unconfirmed"]);
});
