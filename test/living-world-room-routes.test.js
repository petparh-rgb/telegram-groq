import test from "node:test";
import assert from "node:assert/strict";
import {advanceLivePublicMovement,isLiveResidentInTransit} from "../src/living-world/live-executor.js";
import {choosePublicRoutineRoom,householdRoute} from "../src/living-world/resident-room-route.js";
import {getCityZoneRoutine} from "../src/city-routines.js";
import {projectWorldLocation} from "../src/city-world-location.js";

const M=60000;
const at=(hhmm)=>Date.parse("2026-12-07T"+hhmm+":00Z");
const base={worldId:"city",expandedZones:true,cityMs:at("07:15"),realMs:at("07:15"),lastSimulatedAt:"2026-12-07T07:10:00Z"};
const person=(id,name)=>({id,name,age:30});
const stamp=new Date(base.realMs).toISOString();
const adult=person("s","София");
const arrival=(input,result,mins)=>advanceLivePublicMovement({...input,world:result.world,
 cityMs:input.cityMs+mins*M,realMs:input.realMs+mins*M,allowDepart:false});
test("Sofia takes two timed edges from kitchen to living room, with no public room leak",()=>{
 const input={...base,roster:[adult],world:{per_character:{s:{private_zone_id:"homekitchen",private_zone_at:stamp}}}};
 const depart=advanceLivePublicMovement(input);
 assert.equal(depart.departures,1);
 assert.equal(depart.arrivals,0);
 assert.equal(depart.world.per_character.s.private_zone_id,null);
 assert.equal(isLiveResidentInTransit(depart.world,"s"),true);
 assert.deepEqual(depart.world.living_world_execution.journeys.s.householdPath,["homekitchen","home","homeliving"]);
 assert.equal(arrival(input,depart,5).changed,false);
 const landed=arrival(input,depart,10);
 assert.equal(landed.arrivals,1);
 assert.equal(landed.world.per_character.s.private_zone_id,"homeliving");
 assert.equal(landed.world.per_character.s.public_location_id,null);
 assert.equal(isLiveResidentInTransit(landed.world,"s"),false);
 assert.ok(landed.world.living_world_execution.journal.every(event=>event.restrictedOrigin===true));
 assert.doesNotMatch(JSON.stringify(landed.world.living_world_execution.journal),/home(?:kitchen|living)|locationId|householdPath/);
});
test("the household route requires access, confirmed origin and available domestic time",()=>{
 const input={...base,roster:[adult],world:{per_character:{s:{public_location_id:"residential",public_location_at:stamp}}}};
 const entry=advanceLivePublicMovement(input);
 assert.deepEqual(entry.world.living_world_execution.journeys.s.householdPath,["residential","home","homeliving"]);
 assert.equal(advanceLivePublicMovement({...input,roster:[person("s","Анна")]}).changed,false);
 assert.equal(advanceLivePublicMovement({...input,world:{per_character:{s:{}}}}).changed,false);
 assert.equal(advanceLivePublicMovement({...input,world:{...input.world,sofia_private_encounters:[{sofiaId:"s",endedAt:null}]}}).changed,false);
 assert.deepEqual(householdRoute("homehall","homebedroom",base.cityMs),[]);
 assert.deepEqual(householdRoute("homehall","homebathroom",base.cityMs),[]);
 assert.deepEqual(householdRoute("homehall","restprivatehall",base.cityMs),[]);
 const turned=advanceLivePublicMovement({...input,world:entry.world,cityMs:at("10:10"),realMs:at("07:30"),allowDepart:false});
 assert.equal(turned.arrivals,0);
 assert.equal(turned.cancellations,1);
});
test("the same public venue routes different residents to rooms relevant to their confirmed activity",()=>{
 const cityMs=at("13:10"),realMs=cityMs;
 const updated=new Date(realMs).toISOString();
 const citySchedule={schedule_days:[1,2,3,4,5],schedule_start:12,schedule_end:16,schedule_location:"restaurant",schedule_activity:"Личные дела"};
 const roster=[{...person("a","Алина"),citySchedule},{...person("b","Роман"),citySchedule}];
 const activity=(current_activity)=>({public_location_id:"restaurant",public_location_at:updated,last_background_update_at:updated,current_activity});
 const input={...base,roster,cityMs,realMs,lastSimulatedAt:updated,world:{per_character:{a:activity("Листает меню"),b:activity("Вышел на террасу")}}};
 const depart=advanceLivePublicMovement(input);
 assert.equal(depart.departures,2);
 assert.equal(depart.world.living_world_execution.journeys.a.toId,"resthall");
 assert.equal(depart.world.living_world_execution.journeys.b.toId,"restterrace");
 assert.equal(depart.world.per_character.a.public_location_id,null);
 assert.equal(arrival(input,depart,4).changed,false);
 const landed=arrival(input,depart,5);
 assert.equal(landed.arrivals,2);
 assert.equal(landed.world.per_character.a.public_location_id,"resthall");
 assert.equal(landed.world.per_character.b.public_location_id,"restterrace");
});
test("an exact routine room or accepted meeting is never replaced by a background activity hint",()=>{
 const ordinary={locationId:"restaurant",activity:"Личные дела"};
 const previous={current_activity:"Смотрит меню у стойки",public_location_id:"restaurant",last_background_update_at:stamp};
 for(const plan of [{...ordinary,scheduledZoneId:"resthall"},{...ordinary,meetingId:"calendar-booked"}])
  assert.equal(choosePublicRoutineRoom(plan,previous,base.realMs),plan);
 assert.equal(choosePublicRoutineRoom(ordinary,previous,base.realMs+3*60*M),ordinary);
});

test("Sofia follows her lunch route from home to a real café table on idle ticks",()=>{
 const cityMs=Date.parse("2026-12-10T12:53:00Z");
 const observedAt=new Date(cityMs).toISOString();
 const profile=person("s","София");
 const input={...base,roster:[profile],cityMs,realMs:cityMs,lastSimulatedAt:observedAt,privateEgress:true};
 const home={location:"Дом",shared_home_at:observedAt};
 let world={per_character:{s:home}};
 for(const minutes of [0,5,10,15,20,25,30,35,40,45,50,55,60]){
   const now=new Date(cityMs+minutes*M);
   const frame=advanceLivePublicMovement({...input,world,cityMs:+now,realMs:+now});
   world=frame.world;
   const projected=projectWorldLocation({world_state:world},"s",now);
   if(isLiveResidentInTransit(world,"s"))assert.equal(projected,null);
   const goal=getCityZoneRoutine(profile,now);
   if(projected?.locationId===goal.locationId){
     assert.equal(goal.parentLocationId,"cafe");
     assert.ok(world.living_world_execution.journal.some(e=>e.type==="arrive"&&e.locationId===goal.locationId));
     assert.doesNotMatch(JSON.stringify(world.living_world_execution.journal),/"home"|householdPath|privateExitPath/);
     return;
   }
 }
 assert.fail("Sofia never reached the café");
});

test("Sofia takes her shower and uses the bathroom via actual private travel, then leaves it",()=>{
 for(const [start,expected,next] of [["06:10","Принимает душ","homeliving"],["08:15","Ненадолго зашла в туалет","homebalcony"]]){
  const cityMs=at(start);
  const input={...base,roster:[adult],cityMs,realMs:cityMs,lastSimulatedAt:new Date(cityMs-5*M).toISOString(),
    world:{per_character:{s:{private_zone_id:"homeliving",private_zone_at:new Date(cityMs).toISOString()}}}};
  const depart=advanceLivePublicMovement(input);
  assert.deepEqual(depart.world.living_world_execution.journeys.s.householdPath,["homeliving","home","homebathroom"]);
  const landed=arrival(input,depart,10);
  assert.equal(landed.world.per_character.s.private_zone_id,"homebathroom");
  assert.equal(landed.world.per_character.s.current_activity,expected);
  assert.equal(projectWorldLocation({world_state:landed.world},"s",new Date(cityMs+10*M)),null);
  const later=at(start.startsWith("06")?"07:00":"08:40");
  const departAgain=advanceLivePublicMovement({...input,world:landed.world,cityMs:later,realMs:later});
  assert.equal(departAgain.world.living_world_execution.journeys.s.toId,next);
  assert.doesNotMatch(JSON.stringify(departAgain.world.living_world_execution.journal),/homebathroom|душ|туалет/u);
  assert.deepEqual(householdRoute("residential","homebathroom",cityMs),[]);
 }
});

test("Sofia can finish an already departed common-room edge on the first ×12 poll after morning ends",()=>{
 const departure=at("09:00"),real=at("06:00");
 const clock={rate:12,revision:0,realAnchorMs:real,cityAnchorMs:departure};
 const input={...base,roster:[adult],cityMs:departure,realMs:real,lastSimulatedAt:new Date(real).toISOString(),
  world:{city_clock:clock,per_character:{s:{private_zone_id:"homebalcony",private_zone_at:new Date(real).toISOString()}}}};
 const outbound=advanceLivePublicMovement(input);
 assert.equal(outbound.departures,1);
 assert.equal(outbound.world.living_world_execution.journeys.s.toId,"homehall");
 const late=advanceLivePublicMovement({...input,world:outbound.world,cityMs:departure+60*M,realMs:real+5*M});
 assert.equal(late.arrivals,1);
 assert.equal(late.world.per_character.s.private_zone_id,"homehall");
 assert.equal(late.world.per_character.s.public_location_id,null);
 assert.doesNotMatch(JSON.stringify(late.world.living_world_execution.journal),/home(?:hall|balcony)|locationId|householdPath/);
});
