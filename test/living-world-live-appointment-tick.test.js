import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {CITY_NEW_YEAR_FRIENDS,cityNewYearParty} from "../src/night-club.js";
import {advanceSkippedCityMovement} from "../src/living-world/clock-movement-replay.js";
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

test("New Year's Eve moves the City through real routes at ×12, then resumes ordinary routines",()=>{
 const opening=Date.parse("2026-12-31T22:00:00Z");
 const guests=[
  {id:citySofiaId,name:"София",age:28},
  ...["Алина","Артём","Роман"].map((name,i)=>({id:CITY_NEW_YEAR_FRIENDS[i+1],name,age:30})),
  {id:"mayor",name:"Мэр",age:45},
  {id:"dancer",name:"Ника",age:27,citySchedule:{profile_key:"stripclub-dancer-nika"}},
  {id:"park",name:"Лика",age:29,citySchedule:{profile_key:"night-park-lika"}},
  ...Array.from({length:31},(_,i)=>({id:"guest-"+i,name:"Житель "+i,age:30})),
 ];
 const partyRoster=[...guests.map(g=>({...g,cityAddresses:cityResidentAddresses(worldId,g)})),
  {id:"max",name:"Макс",age:35},{id:"minor",name:"Подросток",age:17}];
 assert.equal(cityNewYearParty(new Date(opening-1)),"upcoming");
 assert.equal(cityNewYearParty(new Date(opening)),"gathering");
 assert.equal(cityNewYearParty(new Date(opening+120*M)),"celebrating");
 assert.equal(cityNewYearParty(new Date(opening+480*M)),null);
 const seed={
  city_clock:{rate:12,revision:0,realAnchorMs:opening,cityAnchorMs:opening},
  per_character:Object.fromEntries(partyRoster.map((p,i)=>[p.id,i===0?{location:"Дома",shared_home_at:iso(opening)}:
   i<guests.length&&i%3===0?{location:"Дома",living_world_home_rest:{unitId:p.cityAddresses.home.unitId,at:iso(opening),sinceCityMs:opening-60*M}}:
   {public_location_id:i<guests.length&&i%3===1?"park":"center",public_location_at:iso(opening)}])),
 };
 const tick=(state,at)=>advanceLiveAppointmentTick({world:state,worldId,roster:partyRoster,realMs:at,
  lastSimulatedAt:iso(opening),expandedZones:true,privateEgress:true});
 const first=tick(seed,opening);
 assert.equal(first.living_world_execution.arrivals,0,"a calendar plan is not attendance");
 assert.equal(first.living_world_new_year_arrivals,undefined);
 let next=first;
 for(let now=opening+CITY_APPOINTMENT_POLL_MS;now<=opening+10*M;now+=CITY_APPOINTMENT_POLL_MS)next=tick(next,now);
 for(const {id,name} of guests)assert.equal(next.per_character[id].public_location_id,CITY_NEW_YEAR_FRIENDS.includes(id)?"clublounge":"clubdance",name+" reached the assigned room by midnight");
 assert.equal(next.per_character.max.public_location_id,"center");
 assert.equal(next.per_character.minor.public_location_id,"center");
 assert.equal(next.living_world_presence,undefined,"party co-location is not a recorded private scene or group-plan outcome");
 const toast=next.living_world_new_year_toast;
 assert.deepEqual(toast?.participantIds,CITY_NEW_YEAR_FRIENDS);
 assert.equal(toast.midnight,opening+120*M);
 const attendance=next.living_world_new_year_arrivals;
 assert.deepEqual(attendance.items.map(x=>x.actorId).sort(),[...CITY_NEW_YEAR_FRIENDS].sort());
 assert.ok(attendance.items.every(x=>x.cityMs>=opening&&x.cityMs<toast.midnight&&!x.replayed));
 assert.equal(tick({...next,living_world_execution:{...next.living_world_execution,journal:[]}},opening+40*M).living_world_new_year_arrivals,attendance);
 assert.equal(next.club_intoxication,undefined,"a toast is not proof of alcohol");
 assert.equal(next.sofia_private_encounters,undefined);
 assert.equal(tick(next,opening+11*M).living_world_new_year_toast,toast,"no second roll");
 const frozen={...seed,city_clock:{...seed.city_clock,paused:true}};
 assert.equal(tick(frozen,opening+2*M),frozen);
 assert.equal(tick(next,opening+40*M),next,"06:00: the party no longer starts journeys");
 const skip={...seed,city_clock:{...seed.city_clock,cityAnchorMs:opening+120*M,skippedFromCityMs:opening,revision:1}};
 // The standard clock only permits 1/3/6/12 hours. Start one hour before
 // opening and replay three hours through midnight.
 skip.city_clock.skippedFromCityMs=opening-60*M;
 const replay=advanceSkippedCityMovement({world:skip,worldId,roster:partyRoster,realMs:opening,
  lastSimulatedAt:iso(opening),expandedZones:true,privateEgress:true});
 assert.equal(replay.changed,true);
 assert.equal(replay.world.city_clock_operational_revision,1);
 assert.equal(replay.world.living_world_new_year_toast?.targetId,toast.targetId);
 assert.equal(replay.world.living_world_new_year_toast?.replayed,true);
 assert.equal(replay.world.living_world_new_year_arrivals?.items.length,4);
 assert.ok(replay.world.living_world_new_year_arrivals.items.every(x=>x.replayed&&x.recordedAt===iso(opening)));
 assert.equal(replay.world.living_world_new_year_toast?.recordedAt,iso(opening));
 for(const {id,name} of guests)assert.equal(replay.world.per_character[id].public_location_id,CITY_NEW_YEAR_FRIENDS.includes(id)?"clublounge":"clubdance",name+" also reaches the party during a replay");
});
