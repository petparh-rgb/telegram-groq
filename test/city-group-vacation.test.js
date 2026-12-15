import test from "node:test";
import assert from "node:assert/strict";
import {advanceGroupVacation as advance, groupVacationField as field, formatOwnVacationContext, vacationDueForResident, residentIsVacationing} from "../src/living-world/vacation-flow.js";
import {createCityClock, setCityClockPaused} from "../src/city-clock.js";
import {projectWorldLocation} from "../src/city-world-location.js";

const time=Date.parse("2026-12-15T10:00:00Z");
const worldId="test-group", id="a".repeat(32), min=60000, day=1440*min;
const characters=[{id:"sofia",name:"София",age:23},{id:"artem",name:"Артём",age:30},{id:"vlad",name:"Влад",age:24},{id:"dmitry",name:"Дмитрий",age:32},{id:"max",name:"Макс",age:33}];
const participantIds=characters.slice(0,4).map(c=>c.id);
const fixture=()=>({[field]:{version:1,worldId,id,participantIds,status:"scheduled",createdRealAt:time},
  per_character:Object.fromEntries(characters.map(c=>[c.id,{location:"Парк",public_location_id:"park",public_location_at:new Date(time).toISOString(),personalMarker:c.name}])),
  living_world_city_economy:{marker:"unchanged"}});
const step=(world,cityMinutes,flags={})=>advance({world,worldId,characters,realMs:time+cityMinutes*1000,cityMs:time+cityMinutes*min,...flags});
const context=(world,actorId,cityMinutes)=>formatOwnVacationContext({world,worldId,roster:characters,actorId,realMs:time+cityMinutes*1000,cityMs:time+cityMinutes*min});
test("private group takes the same flight, stays three game days, returns together and remembers only the confirmed trip",()=>{
 const scheduled=fixture();
 assert.equal(context(scheduled,"sofia",1),"");
 const flying=step(scheduled,1);
 assert.equal(flying[field].status,"flying");
 assert.equal(flying[field].arriveCityAt,undefined);
 assert.ok(participantIds.every(actorId=>residentIsVacationing(flying,actorId)&&!projectWorldLocation({world_state:flying},actorId,new Date(time+1000))));
 assert.equal(flying.per_character.max,scheduled.per_character.max);
 assert.equal(flying.living_world_city_economy,scheduled.living_world_city_economy);
 assert.match(context(flying,"dmitry",1),/Сейчас летишь.*София, Артём, Влад/);
 assert.equal(context(flying,"max",1),"");
 assert.equal(step(flying,90),flying);
 const away=step(flying,91);
 assert.equal(away[field].status,"away");
 assert.match(context(away,"sofia",91),/уже прилетели.*Артём, Влад, Дмитрий/);
 const due=time+91*min+3*day;
 assert.equal(vacationDueForResident(away,worldId,"sofia",time+91*min,time+91000),due);
 assert.equal(step(away,(due-time)/min-1),away);
 const returned=step(away,(due-time)/min);
 assert.equal(returned[field].status,"returned");
 assert.ok(participantIds.every(actorId=>!residentIsVacationing(returned,actorId)));
 assert.equal(returned.per_character.sofia.private_zone_id,"homeliving");
 assert.equal(returned.per_character.vlad.public_location_id,"residential");
 assert.match(context(returned,"sofia",(due-time)/min),/уже вернулись/);
 assert.equal(step(returned,(due-time)/min+1),returned);
});
test("group departure never moves only part of the cast or changes a paused city",()=>{
 const world=fixture();
 assert.equal(step(world,1,{occupiedIds:["vlad"]}),world);
 const transit={...world,per_character:{...world.per_character,vlad:{...world.per_character.vlad,living_world_trip_id:"an-actual-trip"}}};
 assert.equal(step(transit,1),transit);
 const paused={...world,city_clock:setCityClockPaused(createCityClock(time),time,true)};
 assert.equal(step(paused,1),paused);
 assert.equal(step(world,1,{characters:characters.map(c=>c.id==="vlad"?{...c,age:17}:c)}),world);
});

test("owner-directed private episodes only occur after arrival and stay only with the two participants",async()=>{
 const {citySofiaId}=await import("../src/city-sofia-wardrobe.js");
 const {cityArtemId,cityVladId,cityDmitryId}=await import("../src/city-story-compositions.js");
 const ids=[citySofiaId,cityArtemId,cityVladId,cityDmitryId,"max"];
 const cast=characters.map((c,i)=>({...c,id:ids[i]}));
 const w=fixture();w.per_character=Object.fromEntries(cast.map(c=>[c.id,{location:"Парк"}]));
 w[field]={...w[field],participantIds:ids.slice(0,4),romancePlan:"coast-v1"};
 w.city_sofia_relationship_trial={version:1,worldId,active:true,startedAt:time,partnerIds:ids.slice(1,4)};
 const run=(world,m)=>step(world,m,{characters:cast});
 const own=(world,actorId,m)=>formatOwnVacationContext({world,worldId,actorId,cityMs:time+m*min,realMs:time+m*1000,roster:cast});
 const flying=run(w,1), away=run(flying,91);
 assert.doesNotMatch(own(away,citySofiaId,91),/ВОСПОМИНАНИЯ О БЛИЗОСТИ/);
 assert.equal(run(away,450),away);
 const first=run(away,451);
 assert.equal(first[field].privateMemories.length,1);
 assert.match(own(first,citySofiaId,451),/Артём предложил остаться/);
 assert.match(own(first,cityArtemId,451),/страстную ночь/);
 assert.doesNotMatch(own(first,cityVladId,451),/страстную ночь/);
 assert.equal(own(first,"max",451),"");
 assert.equal(run(first,452),first);
 const disabled={...first,city_sofia_relationship_trial:{...first.city_sofia_relationship_trial,active:false}};
 assert.equal(run(disabled,1771),disabled);
 const second=run(first,1771), third=run(second,3151), returned=run(third,4411);
 assert.equal(returned[field].status,"returned");
 assert.equal(returned[field].privateMemories.length,3);
 assert.match(own(returned,citySofiaId,4411),/Артём предложил.*танца на террасе.*после позднего ужина/);
 assert.doesNotMatch(own(returned,cityDmitryId,4411),/танца на террасе|страстную ночь/);
});
