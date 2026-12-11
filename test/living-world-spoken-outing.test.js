import test from "node:test";
import assert from "node:assert/strict";
import {cityResidentAddresses} from "../src/city-resident-addresses.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {createCityClock} from "../src/city-clock.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
import {parseSpokenOuting,storeSpokenOutings,readSpokenOutingPlan,settleSpokenOutings} from "../src/living-world/spoken-outing.js";
const city=Date.parse("2026-12-17T12:00:00Z");
const h=3600000,worldId="own-city";
const iso=t=>new Date(t).toISOString();
const actor={id:citySofiaId,name:"София",age:28};
const roster=[{...actor,cityAddresses:cityResidentAddresses(worldId,actor)}];
const seed=()=>({city_clock:createCityClock(city),per_character:{[actor.id]:{location:"Дом",shared_home_at:iso(city)}}});
const saying=(world,text="Я собираюсь в клуб.",sourceId="turn-1")=>storeSpokenOutings({world,worldId,roster,replies:[{character:actor,answer:text}],sourceId,cityMs:city});
const tick=(world,at)=>advanceLivePublicMovement({world,worldId,roster,realMs:at,cityMs:at,lastSimulatedAt:iso(city),expandedZones:true,privateEgress:true,onlyAppointmentDepart:true});
test("only direct commitments become plans; questions, guesses and third parties are ignored",()=>{
 for(const s of ["— Я сегодня пойду в ночной клуб.","Собираюсь в клуб вечером."])assert.equal(parseSpokenOuting(s),"plan");
 for(const s of ["Я пойду в клуб?","Я пойду в клуб, если захочу.","Может, я пойду в клуб.","Он собирается в клуб.","Ты идёшь в клуб?","Я, наверное, пойду в клуб.","Я пойду в клуб завтра."])assert.equal(parseSpokenOuting(s),null,s);
 assert.equal(parseSpokenOuting("Я пойду в клуб. Нет. Я не пойду в клуб."),"cancel");
});
test("Sofia's spoken promise survives a pause and produces an actual nighttime arrival",()=>{
 let world=saying(seed());
 const plan=readSpokenOutingPlan(world,worldId,actor.id,city);
 assert.equal(plan.opensAt,city+10*h);
 assert.equal(world.living_world_execution,undefined);
 assert.equal(saying(world),world);
 assert.equal(tick(world,plan.opensAt-60000).departures,0);
 const paused={...world,city_clock:{...world.city_clock,paused:true}};
 assert.equal(tick(paused,plan.opensAt).changed,false);
 for(let i=0;i<18;i++)world=tick(world,plan.opensAt+i*5*60000).world;
 assert.equal(world.living_world_spoken_outings.items[0].status,"arrived");
 assert.ok(world.living_world_execution.journal.some(e=>e.actorId===actor.id&&e.type==="arrive"&&e.locationId==="nightclub"));
 assert.equal(readSpokenOutingPlan(world,worldId,actor.id,city+11*h),null);
});
test("a later direct cancellation or expiry must not turn into arrival",()=>{
 const world=saying(seed());
 const cancelled=saying(world,"Не пойду в клуб.","turn-2");
 assert.equal(cancelled.living_world_spoken_outings.items[0].status,"cancelled");
 assert.equal(tick(cancelled,city+10*h).departures,0);
 const missed=settleSpokenOutings(world,worldId,city+20*h);
 assert.equal(missed.living_world_spoken_outings.items[0].status,"missed");
 assert.equal(missed.living_world_spoken_outings.items[0].arrivalId,undefined);
});

test("time skip follows the club plan and records guard evidence even with a pending hotel invitation",async()=>{
 const {advanceSkippedCityMovement}=await import("../src/living-world/clock-movement-replay.js");
 const {skipCityClock}=await import("../src/city-clock.js");
 const {changeHotelBooking}=await import("../src/living-world/hotel-booking.js");
 const guard={id:"80000000-0000-4000-8000-000000000001",name:"Игорь Белов",age:"42",citySchedule:{profile_key:"max-personal-security"}};
 const guest={id:"80000000-0000-4000-8000-000000000002",name:"Михаил",age:36};
 const people=[...roster,guard,guest];
 const from=city+6*h,real=city+90*60000;
 let world=saying(seed());
 const offer=changeHotelBooking({world,worldId,actorId:actor.id,action:{type:"propose",guestId:guest.id},roster:people,cityMs:from,realMs:real});
 assert.equal(offer.ok,true);
 world={...offer.world,city_clock:skipCityClock(world.city_clock,real,12,0),
  living_world_security_assignment:{version:1,worldId,id:"0123456789abcdef0123456789abcdef",sofiaId:actor.id,
    guardId:guard.id,amount:25000,durationMs:24*h,status:"working",quotedAt:from-5,observations:[],
    start:from,realStart:real,due:from+24*h}};
 const result=advanceSkippedCityMovement({world,worldId,roster:people,realMs:real,lastSimulatedAt:iso(city),expandedZones:true,privateEgress:true});
 const plan=result.world.living_world_spoken_outings.items[0];
 assert.equal(plan.status,"arrived");
 assert.ok(result.world.living_world_execution.journal.some(e=>e.id===plan.arrivalId&&e.locationId==="nightclub"));
 assert.ok(result.world.living_world_security_assignment.observations.some(e=>/ночной клуб/iu.test(e.text)));
 assert.deepEqual(result.world.living_world_hotel_booking,offer.world.living_world_hotel_booking);
 assert.equal(result.world.living_world_security_assignment.status,"working");
});
