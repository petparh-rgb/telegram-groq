import test from "node:test";
import assert from "node:assert/strict";
import { CITY_NEW_YEAR_FRIENDS } from "../src/night-club.js";
import { groupPlanId,mergePublicGroupPlans,projectPublicGroupPlans } from "../src/city-group-plans.js";
import { cityResidentAddresses } from "../src/city-resident-addresses.js";
import { advanceLiveAppointmentTick,CITY_APPOINTMENT_POLL_MS } from "../src/living-world/live-appointment-tick.js";
import { observePublicPlanPresence,readOwnPublicActivity } from "../src/living-world/live-activity.js";
import { readOwnHolidayEncore,replyToHolidayEncore,projectHolidayEncoreCalendar,readHolidayEncoreNews } from "../src/living-world/holiday-encore.js";
import {advanceSkippedCityMovement} from "../src/living-world/clock-movement-replay.js";

const M=60_000,worldId="encore-test";
const start=Date.UTC(2027,0,4,22,30),end=start+120*M,open=start-30*M,iso=ms=>new Date(ms).toISOString();
const roster=["София","Алина","Артём","Роман"].map((name,i)=>{
 const p={id:CITY_NEW_YEAR_FRIENDS[i],name,age:28};
 return {...p,cityAddresses:cityResidentAddresses(worldId,p)};
});
const participants=CITY_NEW_YEAR_FRIENDS.slice().sort(),sofia=CITY_NEW_YEAR_FRIENDS[0];
const plan={participant_ids:participants,location_id:"clublounge",activity:"holiday-encore",starts_at:iso(start),ends_at:iso(end)};
const plans=mergePublicGroupPlans([],[plan],roster,new Date(open));
const clock={rate:12,revision:0,realAnchorMs:open,cityAnchorMs:open};
const initialReceipts={items:[{cityMs:81}]};
function seed(){
 return {city_clock:clock,public_group_plans:plans,city_holiday_encore:{
  version:1,worldId,participantIds:participants,startsAt:start,endsAt:end,planId:groupPlanId(plan),
 },living_world_new_year_toasts:initialReceipts,
 per_character:Object.fromEntries(roster.map((p,i)=>[p.id,i===0?{location:"Дома",shared_home_at:iso(open)}:
  {public_location_id:i===1?"park":"center",public_location_at:iso(open)}]))};
}
const tick=(world,realMs)=>advanceLiveAppointmentTick({world,worldId,roster,realMs,lastSimulatedAt:iso(open),expandedZones:true,privateEgress:true});

test("one-off party reaches the real lounge and persists one shared memory without touching the old holiday",()=>{
 assert.equal(plans.length,1);
 assert.ok(projectPublicGroupPlans(plans,roster,new Date(open)).every(r=>r.activity==="Повторный праздничный вечер"));
 assert.deepEqual(mergePublicGroupPlans([],[{...plan,starts_at:iso(start-90*M),ends_at:iso(start+30*M)}],roster,new Date(open-2*3600000)),[]);
 let state=seed();
 assert.equal(state.city_holiday_encore.outcome,undefined);
 assert.equal(readHolidayEncoreNews(state,worldId,start),null);
 assert.match(replyToHolidayEncore({world:state,worldId,actorId:sofia,realMs:open,cityMs:open,query:"Как повторный вечер?"}),/ещё впереди/);
 for(let now=open;now<=open+12*M;now+=CITY_APPOINTMENT_POLL_MS)state=tick(state,now);
 assert.ok(state.city_holiday_encore.outcome);
 for(const id of participants)assert.ok(state.living_world_execution.journal.some(e=>e.actorId===id&&e.type==="arrive"&&e.locationId==="clublounge"),id);
 assert.deepEqual(state.city_holiday_encore.outcome.participantIds,participants);
 assert.equal(state.city_holiday_encore.outcome.celebration,"toast");
 const purged={...state,living_world_execution:{...state.living_world_execution,journal:[]},living_world_presence:undefined};
 for(const actorId of participants){
  assert.match(readOwnHolidayEncore({world:purged,worldId,actorId,realMs:open+60*M})[0].text,/София, Алина, Артём, Роман/);
  assert.ok(readOwnPublicActivity({world:purged,worldId,actorId,realMs:open+60*M}).some(p=>p.id.startsWith("encore-")));
 }
 assert.deepEqual(readOwnHolidayEncore({world:purged,worldId,actorId:"max",realMs:open+60*M}),[]);
 assert.equal(state.living_world_new_year_toasts,initialReceipts);
 assert.match(projectHolidayEncoreCalendar(purged,worldId,end)[0].activity,/встреча подтверждена/);
 assert.match(readHolidayEncoreNews(purged,worldId,end).title,/состоялся/);
 assert.equal(tick(state,open+12*M).city_holiday_encore.outcome,state.city_holiday_encore.outcome);
});

test("plan, stale positions and an unverified skipped evening cannot create a party",()=>{
 const s=seed(),sitting={...s,per_character:Object.fromEntries(participants.map(id=>[id,{public_location_id:"clublounge",public_location_at:iso(open+3*M)}]))};
 const result=observePublicPlanPresence({world:sitting,worldId,roster,cityMs:start+6*M,realMs:open+3*M});
 assert.equal(result.world.city_holiday_encore.outcome,undefined);
 assert.equal(tick(s,open+13*M).city_holiday_encore.outcome,undefined);
});

test("a forward replay runs the routes and commits only actual simulated co-presence",()=>{
 const s=seed(),from=open-60*M,to=open+120*M;
 const jump={...s,city_clock:{...clock,cityAnchorMs:to,skippedFromCityMs:from,revision:1}};
 const replay=advanceSkippedCityMovement({world:jump,worldId,roster,realMs:open,lastSimulatedAt:iso(open),expandedZones:true,privateEgress:true});
 assert.equal(replay.changed,true);
 assert.equal(replay.world.city_holiday_encore.outcome?.recordedAt,iso(open));
 assert.equal(replay.world.city_holiday_encore.outcome?.replayed,true);
});
