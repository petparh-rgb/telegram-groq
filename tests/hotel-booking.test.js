import {test} from "node:test";
import assert from "node:assert/strict";
import {changeHotelBooking,expireHotelBooking} from "../src/living-world/hotel-booking.js";
const a="10000000-0000-0000-0000-000000000001",b="10000000-0000-0000-0000-000000000002",
 c="10000000-0000-0000-0000-000000000003",id="10000000-0000-0000-0000-000000000004";
const worldId="test",base=Date.parse("2026-01-01T00:00:00Z");
const roster=[{id:a,name:"София",age:31},{id:b,name:"Роман",age:32},{id:c,name:"Влад",age:30}];
const input=(world,actorId,action,offset=0,more={})=>({world,worldId,actorId,action,roster,cityMs:base+offset,realMs:base+offset,newId:()=>id,...more});
const run=(...args)=>changeHotelBooking(input(...args));
const start=()=>run({},a,{type:"propose",guestId:b}).world;
const cmd=(type,revision=0)=>({type,id,revision});
const accept=world=>run(world,b,cmd("accept"),100).world;
const accepted=()=>accept(start());
function landed(world){
 const at=new Date(base+200).toISOString();
 return {...world,per_character:Object.fromEntries([a,b].map(x=>[x,{public_location_id:"hotel",public_location_at:at}])),
 living_world_execution:{journal:[a,b].map(actorId=>({worldId,type:"arrive",locationId:"hotel",actorId,recordedAt:at,cityMs:base+200}))}};
}

test("hold binds the room, world and two adults; only the guest accepts in a later checkpoint",()=>{
 const world=start();
 assert.equal(world.living_world_hotel_booking.roomId,"hotelroom");
 for(const who of [a,c])assert.equal(run(world,who,cmd("accept"),100).ok,false);
 assert.equal(run(world,b,cmd("accept")).ok,false);
 assert.equal(run(world,b,{...cmd("accept"),actorId:b},100).ok,false);
 assert.equal(run(world,b,cmd("accept"),100,{worldId:"different"}).ok,false);
 assert.equal(run(world,b,cmd("accept"),100,{roster:roster.map(x=>x.id===b?{...x,age:17}:x)}).ok,false);
 assert.equal(run(world,c,{type:"propose",guestId:b},100).reason,"room_taken");
 assert.equal(accept(world).living_world_hotel_booking.status,"accepted");
 assert.equal(run(world,b,cmd("decline"),100).world.living_world_hotel_booking.status,"declined");
 assert.equal(run(accept(world),a,cmd("cancel",1),200).world.living_world_hotel_booking.status,"cancelled");
});
test("check-in requires fresh independent executor arrivals from both participants",()=>{
 const world=landed(accepted());
 for(const altered of [
  {...world,living_world_execution:undefined},
  {...world,living_world_execution:{journal:world.living_world_execution.journal.slice(0,1)}},
  {...world,living_world_execution:{journal:world.living_world_execution.journal.map(e=>({...e,cityMs:base+99}))}},
  {...world,living_world_execution:{...world.living_world_execution,journeys:{[a]:{id:"in-transit"}}}},
  {...world,per_character:{...world.per_character,[b]:{...world.per_character[b],private_zone_id:"bedroom"}}},
 ])assert.equal(run(altered,a,cmd("check_in",1),300).ok,false);
 assert.equal(run(world,c,cmd("check_in",1),300).ok,false);
 assert.equal(run(world,a,cmd("check_in",0),300).ok,false);
 assert.equal(run(world,a,cmd("check_in",1),300,{realMs:base+31*60_000}).ok,false);
});
test("consumption and positions are atomic; leave and expired hold always allow lobby egress",()=>{
 const initial=landed(accepted()), r=run(initial,a,cmd("check_in",1),300);
 assert.equal(r.ok,true);
 for(const who of [a,b]){
  assert.equal(r.world.per_character[who].private_zone_id,"hotelroom");
  assert.equal(r.world.per_character[who].public_location_id,null);
 }
 assert.equal(r.world.living_world_execution,initial.living_world_execution);
 assert.equal(r.world.sofia_private_encounters,undefined);
 assert.equal(run(r.world,a,cmd("check_in",1),400).ok,false);
 assert.equal(run(r.world,a,cmd("check_in",2),400).ok,false);
 assert.equal(run(r.world,c,cmd("leave",2),400).ok,false);
 const released=run(r.world,b,cmd("leave",2),400,{roster:[]}).world;
 assert.equal(released.living_world_hotel_booking.status,"checked_out");
 assert.equal(released.per_character[a].public_location_id,"hotel");
 assert.equal(released.per_character[b].hotel_booking_id,undefined);
 assert.equal(run(released,a,cmd("check_in",3),500).ok,false);
 const expired=(world,cityMs)=>expireHotelBooking({world,worldId,cityMs,realMs:cityMs});
 const checkout=r.world.living_world_hotel_booking.checkedInAt+3_600_000;
 assert.equal(expired(r.world,checkout-1),r.world);
 assert.equal(expired(r.world,checkout).per_character[a].public_location_id,"hotel");
 const waiting=start(),deadline=waiting.living_world_hotel_booking.expiresAt;
 assert.equal(expired(waiting,deadline-1),waiting);
 assert.equal(expired(waiting,deadline).living_world_hotel_booking.status,"expired");
});
