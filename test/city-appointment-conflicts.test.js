import test from "node:test";
import assert from "node:assert/strict";
import {changeCityPlayerInvitation} from "../src/city-player-invitations.js";
import {advancePublicInvitations} from "../src/living-world/public-invitations-bridge.js";
import {advancePublicAppointmentLifecycle} from "../src/living-world/public-appointment-lifecycle.js";
import {isCityActionMessage,resolveCityTextAction} from "../src/city-text-actions.js";

import {confirmedCityPlayerArrival,playerInvitationsForMap} from "../src/city-meetings.js";
import {advanceLiveAppointmentTick,CITY_APPOINTMENT_POLL_MS} from "../src/living-world/live-appointment-tick.js";
import {createCityClock,CITY_CLOCK_RATES} from "../src/city-clock.js";

const H=3600000,now=Date.parse("2026-12-21T14:00:00Z");
const iso=ms=>new Date(ms).toISOString();
const a="5cd10d42-9b81-401b-91f1-ac6c96bdaf64",b="0129819b-5b1b-4509-bca6-8b4fc08f99ca";
const roster=[{id:a,name:"Алина",age:27},{id:b,name:"Артём",age:30}];
const scope={worldId:"calendar",roster,realMs:now,cityMs:now,world:{}};
const slot=now+4*H;
const book=(world,locationId="park")=>changeCityPlayerInvitation({...scope,world,preferredStartsAt:slot,
 action:{action:"invite",characterId:a,locationId}});
const propose=(world,start=slot,host=b)=>advancePublicInvitations({world,characters:roster,now:new Date(now),proposals:[
 {host_id:host,guest_id:host===a?b:a,location_id:"cafe",activity:"coffee",starts_at:iso(start),ends_at:iso(start+H)}
]});

test("player meetings reserve either participant for NPC proposals, with open interval ends",()=>{
 const booking=book({});
 assert.equal(booking.item.status,"accepted");
 const world={city_player_invitations:booking.ledger};
 for(const host of [a,b]){
  assert.equal(propose(world,slot,host).ledger.items.length,0);
  assert.equal(propose(world,slot+1.5*H,host).ledger.items.length,0);
  assert.equal(propose(world,slot+2*H,host).ledger.items.length,1);
 }
 const cancelled=changeCityPlayerInvitation({...scope,world,action:{action:"cancel",id:booking.item.id}});
 assert.equal(propose({city_player_invitations:cancelled.ledger}).ledger.items.length,1);
});

test("acceptance rechecks time against player bookings made after the proposal in both directions",()=>{
 const {ledger,plans}=propose({});
 const pending={living_world_public_invitations:ledger,public_group_plans:plans};
 const world={...pending,city_player_invitations:book(pending).ledger};
 const at=now+H/2;
 const decide=world=>advancePublicInvitations({world,characters:roster,now:new Date(at),
  responses:[{actor_id:a,invitation_id:ledger.items[0].id,decision:"accept"}]});
 assert.equal(decide(world).plans.length,0);
 const next=advancePublicAppointmentLifecycle({...scope,world,characters:roster,realMs:at,cityMs:at});
 assert.equal(next.city_player_invitations.items[0].status,"accepted");
 assert.equal(next.public_group_plans.length,0);
 assert.equal(next.living_world_public_invitations.items[0].status,"declined");
 const accepted=decide(pending);
 assert.equal(accepted.plans.length,1);
 assert.equal(book({public_group_plans:accepted.plans}).item.status,"declined");
});

const send=(message,cityMs=now)=>resolveCityTextAction({...scope,cityMs,realMs:cityMs,payload:{recipient:a,message}});
test("an invitation hint routes back to the same action and honours the exact time",()=>{
 const at=now+6*H;
 const example=send("Давай встретимся в кафе завтра",at).text.match(/«([^»]+)»/u)[1];
 assert.equal(isCityActionMessage(example),true);
 assert.equal(send(example,at).world.city_player_invitations.items[0].status,"declined","work still blocks a weekday");
 const row=send(example,Date.parse("2026-12-25T20:00:00Z")).world.city_player_invitations.items[0];
 assert.equal(row.status,"accepted");
 assert.equal(row.startsAt,Date.parse("2026-12-26T10:30:00Z"));
 assert.equal(send("Пойдём в кафе").world.city_player_invitations.items[0].status,"accepted");
});
test("negative or ambiguous invitations never silently pick another time",()=>{
 for(const phrase of ["Не пойдем в кафе","Давай не пойдём в кафе","Не позови меня в кафе",
   ...["в 18:75","в 18:7","в 18.75","в 27","в 18:30 или в 19:00","сегодня или завтра в 18:00","18:30"].map(t=>"Давай встретимся в кафе "+t)]){
  assert.equal(send(phrase)?.world,scope.world,phrase);
 }
});

for(const rate of CITY_CLOCK_RATES)test("fast player routes arrive without closing the booking at ×"+rate,()=>{
 for(const locationId of ["park","cafe","cafewindow","waterfront","restaurant","mall"]){
  const booking=book({},locationId);
  assert.equal(booking.item.status,"accepted",locationId);
  const clock={...createCityClock(now),rate};
  const from=now+(slot-now-H/2)/clock.rate,at=now+(slot-now)/clock.rate;
  let world={city_player_invitations:booking.ledger,city_clock:clock,
   per_character:{[a]:{public_location_id:"center",public_location_at:iso(from)}}};
  const step=realMs=>advanceLiveAppointmentTick({...scope,world,realMs,lastSimulatedAt:iso(now),expandedZones:true,privateEgress:true});
  const check=realMs=>confirmedCityPlayerArrival({world,worldId:scope.worldId,characterId:a,locationId,invitationId:booking.item.id,realMs});
  assert.equal(step(from-1),world);
  for(let t=from;t<=at;t+=CITY_APPOINTMENT_POLL_MS)world=step(t);
  assert.ok(world.living_world_execution?.journal.some(e=>e.actorId===a&&e.type==="arrive"&&e.locationId===locationId));
  assert.equal(world.city_player_invitations.items[0].status,"accepted");
  assert.equal(check(at-1),null);
  assert.equal(check(at)?.locationId,locationId);
  assert.equal(check(at+16*60000),null);
 }
});
test("meeting confirmation rejects stale, historical, pre-booking, conflicting and paused observations",()=>{
 const booking=book({});
 const check=(age,extra={},person={})=>{
  const world={city_player_invitations:booking.ledger,...extra,per_character:{
   [a]:{public_location_id:"park",public_location_at:iso(slot-age),...person}}};
  return confirmedCityPlayerArrival({world,worldId:scope.worldId,characterId:a,locationId:"park",invitationId:booking.item.id,realMs:slot});
 };
 assert.equal(check(60000)?.locationId,"park");
 assert.equal(check(110*60000),null);
 assert.equal(check(-1),null);
 assert.equal(check(60000,{}, {living_world_historical_public_at:iso(slot-60000)}),null);
 assert.equal(check(60000,{}, {private_zone_id:"homekitchen"}),null);
 assert.equal(check(60000,{city_clock:createCityClock(slot)}),null);
 assert.equal(check(10*60000,{city_clock:createCityClock(slot-H,slot-4*H)}),null);
 assert.equal(check(0,{city_clock:{...createCityClock(slot),paused:true,manualPause:true}}),null);
 assert.equal(check(60000,{living_world_execution:{journal:[{
  worldId:scope.worldId,actorId:a,type:"depart",recordedAt:iso(slot-1000)}]}}),null);
});

function waitingFixture(rate=4,locationId="cafe"){
 const booking=book({},locationId),clock={...createCityClock(now),rate};
 const from=now+(slot-now-H/2)/rate,at=now+(slot-now)/rate,end=at+2*H/rate;
 const first={city_player_invitations:booking.ledger,city_clock:clock,
  per_character:{[a]:{public_location_id:"center",public_location_at:iso(from)}}};
 const step=(world,realMs)=>advanceLiveAppointmentTick({...scope,world,realMs,lastSimulatedAt:iso(now),expandedZones:true,privateEgress:true});
 const check=(world,realMs)=>confirmedCityPlayerArrival({world,worldId:scope.worldId,characterId:a,locationId,invitationId:booking.item.id,realMs});
 return {first,step,check,from,at,end,locationId};
}

test("a live waiting guest stays available for the full booking, without another arrival or automatic meeting",()=>{
 for(const rate of CITY_CLOCK_RATES)for(const venue of ["cafe","cafewindow","park"]){
  const {first,step,check,from,at,end}=waitingFixture(rate,venue);
  let snapshot=first,arrival;
  for(let t=from;t<end;t+=CITY_APPOINTMENT_POLL_MS){
   snapshot=step(snapshot,t);
   if(t<at)continue;
   arrival??=snapshot.per_character[a].public_location_at;
   assert.equal(check(snapshot,t)?.locationId,venue,"×"+rate+" at "+iso(t));
   assert.equal(snapshot.per_character[a].public_location_at,arrival);
   assert.equal(snapshot.city_player_invitations.items[0].status,"accepted");
  }
  assert.equal(check(snapshot,end-1)?.observedAt,arrival);
  assert.equal(check(snapshot,end),null);
  assert.equal(snapshot.living_world_execution.journal.filter(e=>e.locationId===venue&&e.type==="arrive").length,1);
 }
});

test("waiting cannot revive a stale pin, a stopped poll or an interrupted trip",()=>{
 const {first,step,check,from,at}=waitingFixture();
 let w=first;
 for(let t=from;t<=at;t+=CITY_APPOINTMENT_POLL_MS)w=step(w,t);
 const later=at+16*60000;
 assert.equal(check(step(w,later),later),null);
 const poll=world=>{
  for(let t=at;t<=later;t+=CITY_APPOINTMENT_POLL_MS)world=step(world,t);
  return world;
 };
 const stale={...w,per_character:{[a]:{public_location_id:"cafe",public_location_at:iso(at-110*60000)}}};
 assert.equal(check(poll(stale),later),null);
 const onSite={...first,per_character:{[a]:{public_location_id:"cafe",public_location_at:iso(at-60000)}}};
 const waitingOnSite=poll(onSite);
 assert.ok(check(waitingOnSite,later));
 assert.equal(waitingOnSite.living_world_execution,undefined);
 assert.equal(waitingOnSite.per_character[a].public_location_at,iso(at-60000));
 const origin={...onSite,living_world_resident_origins:{version:1,worldId:scope.worldId,initializedAt:iso(at-60000),
  entries:[{actorId:a,locationId:"cafe",source:"author_initialization"}]}};
 assert.equal(check(poll(origin),later),null);
 const valid=poll(w);
 assert.ok(check(valid,later));
 const {items}=valid.city_player_invitations;
 const waiting=items[0].waiting;
 assert.ok(waiting.checkedAt>waiting.arrivedAt);
 assert.equal(check(step(valid,waiting.checkedAt+15*60000+1),waiting.checkedAt+15*60000+1),null);
 for(const patch of [{invitationId:b},{characterId:b},{worldId:"another"},{locationId:"mall"},{revision:1},
    {arrivedAt:waiting.arrivedAt+1},{checkedAt:later+1},{checkedAt:later-15*60000-1}]){
  const guest={...items[0],waiting:{...waiting,...patch}};
  assert.equal(check({...valid,city_player_invitations:{version:1,items:[guest]}},later),null);
 }
 for(const type of ["depart","arrive","cancel_journey"]){
  const moved={type,actorId:a,worldId:scope.worldId,recordedAt:iso(later-1000),locationId:"mall"};
  assert.equal(check({...valid,living_world_execution:{...valid.living_world_execution,journal:[moved]}},later),null);
 }
 assert.equal(check({...valid,city_clock:{...valid.city_clock,paused:true}},later),null);
 assert.equal(check({...valid,living_world_execution:{...valid.living_world_execution,journeys:{[a]:{id:"trip"}}}},later),null);
 assert.equal(check({...valid,city_clock:{...valid.city_clock,revision:1},city_clock_processed_revision:1},later),null);
});

test("the map exposes only the current room's verified join action and no private proof",()=>{
 const {first,step,from,at,locationId}=waitingFixture();
 const realMs=at+16*60000;
 let world=first;
 for(let t=from;t<=realMs;t+=CITY_APPOINTMENT_POLL_MS)world=step(world,t);
 const original=structuredClone(world);
 const [row]=playerInvitationsForMap({...scope,world,realMs,locationId});
 assert.equal(row.canJoin,true);
 assert.doesNotMatch(JSON.stringify(row),/waiting|checkedAt|arrivedAt|public_location/);
 for(const args of [{locationId:"park"},{worldId:"wrong"},{realMs:at-1},{realMs:at+30*60000}]){
  const [unavailable]=playerInvitationsForMap({...scope,world,realMs,locationId,...args});
  assert.equal(unavailable.canJoin,false);
 }
 assert.deepEqual(world,original);
});
