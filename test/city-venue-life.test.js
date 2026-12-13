import test from "node:test";
import assert from "node:assert/strict";
import {advanceCityVenueIncidents,readCityVenueCondition,adjustCityVenueRoutine,
 readCityVenueIncidentNews,readCityVenueIncidentWitnessPosts,formatCityVenueIncidentContext} from "../src/city-venue-life.js";
import {readCitySocial,changeCitySocialLike} from "../src/city-social.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
import {getCityZoneRoutine} from "../src/city-routines.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";

const M=60000,DAY=24*60*M;
const t=Date.parse("2026-12-10T12:40:00Z");
const worldId="venue-test";
const workerId="8e9161d9-11ac-427f-879a-4522b22da129", guestId="8462bddd-5287-43cb-b206-3412ea646b60";
const sofia={id:citySofiaId,name:"София",age:30};
const worker={id:workerId,name:"Полина",age:34,profession:"Бариста"};
const guest={id:guestId,name:"Илья",age:31};
const roster=[sofia,worker,guest];
const stamp=n=>new Date(n).toISOString();
const pos=(id,at=t)=>({public_location_id:id,public_location_at:stamp(at)});
const input={per_character:{[sofia.id]:pos("cafe"),[workerId]:pos("cafecounter"),[guestId]:pos("cafewindow",t-21*M)}};
const step=(world,at=t,realMs=at)=>advanceCityVenueIncidents({world,worldId,roster,realMs,cityMs:at});
const news=(world,cityMs=t)=>readCityVenueIncidentNews({world,worldId,cityMs});
const context=(world,characterId,realMs=t,cityMs=realMs)=>formatCityVenueIncidentContext({world,worldId,characterId,realMs,cityMs});
const social=(world,at)=>({world,worldId,roster,realMs:at,cityMs:at});

test("venue life declares a bounded closure in the world, not in a read or a skipped period",()=>{
 assert.equal(news(input).length,0);
 assert.equal(step(input,t-7*60*M),input);
 const world=step(input);
 assert.notEqual(world,input);
 assert.equal(step(world),world);
 assert.equal(news(world).length,2);
 assert.match(news(world)[1].text,/заходите в основной зал/u);
 assert.match(news(world)[0].text,/Сильные порывы/u);
 assert.equal(news(world,t+90*M)[0].key,news(world)[0].key);
 assert.match(news(world,t+90*M)[0].text,/снято/u);
 assert.equal(step(world,t+DAY),world);
 assert.equal(news(step(world,t+5*DAY),t+5*DAY).length,4);
 assert.equal(readCityVenueIncidentNews({world,worldId:"another",cityMs:t}).length,0);
 assert.equal(readCityVenueCondition({world,worldId,roster,locationId:"cafepatio",realMs:t,cityMs:t}).closedZone,"cafepatio");
 assert.equal(readCityVenueCondition({world,worldId,roster,locationId:"cafepatio",realMs:t+90*M,cityMs:t+90*M}).closedZone,undefined);
 assert.equal(readCityVenueCondition({world,worldId,roster,locationId:"homehall",realMs:t,cityMs:t}),null);
});

test("read directions and public art stay distinct and only confirmed witnesses speak firsthand",()=>{
 const world=step(input);
 assert.match(context(world,sofia.id),/в кафе в это время/u);
 assert.match(context(world,workerId),/у стойки/u);
 assert.equal(context(world,guestId),"");
 const before=readCityVenueIncidentWitnessPosts({world,worldId,cityMs:t+45*M,realMs:t+45*M});
 assert.deepEqual(before,[]);
 const params=social(world,t+90*M);
 const publicFeed=readCitySocial(params);
 const guestVoice=publicFeed.posts.find(p=>p.characterId===sofia.id&&p.title==="Кофе не на террасе");
 const staffVoice=publicFeed.posts.find(p=>p.characterId===workerId&&p.title==="Что поменялось у стойки");
 const newsroom=readCitySocial({...params,news:true}).posts.find(p=>p.title==="Кафе закрыло террасу из-за ветра");
 assert.ok(guestVoice&&staffVoice&&newsroom);
 assert.equal(new Set([guestVoice.text,staffVoice.text,newsroom.text]).size,3);
 assert.ok(changeCitySocialLike(params,{id:guestVoice.id,liked:true})?.changed);
 assert.ok(!readCitySocial({...params,mature:true}).posts.some(p=>p.id===guestVoice.id));
 const newGuest={...world,per_character:{...world.per_character,[guestId]:pos("cafehall",t+6*M)}};
 assert.equal(context(newGuest,guestId,t+6*M),"");
 assert.match(context(step(newGuest,t+6*M),guestId,t+6*M),/Подтверждённое/u);
 assert.equal(context(world,sofia.id,t-1),"");
 const stale={...input,per_character:{...input.per_character,[sofia.id]:{...pos("cafewindow"),private_zone_id:"homekitchen"}}};
 assert.equal(context(step(stale),sofia.id),"");
 const noStaff={...input,per_character:{...input.per_character,[workerId]:pos("cafehall")}};
 assert.doesNotMatch(context(step(noStaff),workerId),/стойки/u);
});

test("venue rhythm is time-specific and live crowds require actual recent present guests",()=>{
 const morning=t-3*60*M;
 const evening=t+6*60*M;
 const now=readCityVenueCondition({world:input,worldId,roster,locationId:"cafe",realMs:morning,cityMs:morning});
 assert.equal(now.label,"Утренний кофе");
 assert.equal(now.crowd,"unconfirmed");
 assert.equal(now.usualPeak,true);
 const dinner=readCityVenueCondition({world:input,worldId,roster,locationId:"resthall",realMs:evening,cityMs:evening});
 assert.equal(dinner.label,"Время ужина");
 assert.equal(dinner.crowdLabel,null);
 const busy=[...roster];
 const positions={...input.per_character,[guestId]:pos("cafewindow")};
 for(const n of [1,2,3]){
  const id="00000000-0000-4000-8000-00000000000"+n;
  busy.push({id,name:"Гость "+n,age:30});
  positions[id]=pos("cafehall");
 }
 assert.equal(readCityVenueCondition({world:{per_character:positions},worldId,roster:busy,locationId:"cafe",realMs:t,cityMs:t}).crowd,"busy");
});

test("walk-in Sofia goes indoors on a real executor route; appointments and shifts are unchanged",()=>{
 const world=step(input);
 const ordinary={locationId:"cafepatio",activity:"Свободное время"};
 const adapt=routine=>adjustCityVenueRoutine({world,worldId,roster,routine,character:sofia,realMs:t,cityMs:t});
 assert.equal(adapt(ordinary).locationId,"cafehall");
 for(const routine of [{...ordinary,scheduledZoneId:"cafepatio"},{...ordinary,meetingId:"booked"},{...ordinary,activity:"Рабочие дела"},{...ordinary,needKind:"social"}])
  assert.equal(adapt(routine),routine);
 assert.equal(getCityZoneRoutine(sofia,new Date(t)).locationId,"cafepatio");
 const config={worldId,roster:[sofia],expandedZones:true,cityMs:t,realMs:t,lastSimulatedAt:stamp(t-5*M)};
 const open=advanceLivePublicMovement({...config,world:input});
 assert.equal(open.world.living_world_execution.journeys[sofia.id].toId,"cafepatio");
 const depart=advanceLivePublicMovement({...config,world});
 assert.equal(depart.world.living_world_execution.journeys[sofia.id].toId,"cafehall");
 const arrive=advanceLivePublicMovement({...config,world:depart.world,realMs:t+5*M,cityMs:t+5*M,allowDepart:false});
 assert.equal(arrive.arrivals,1);
 assert.equal(arrive.world.per_character[sofia.id].public_location_id,"cafehall");
});

test("club sound check changes walk-in routes, not agreements, and leaves verifiable posts and memory",()=>{
 const hour=Date.parse("2027-01-03T22:10:00Z");
 const start={per_character:{[sofia.id]:pos("clubbar",hour),[guestId]:pos("homehall",hour)}};
 const empty={}; assert.equal(step(empty,hour),empty); // no witness: no generated event
 const closed=step(start,hour);
 const args={world:closed,worldId,roster,realMs:hour,cityMs:hour};
 assert.equal(readCityVenueCondition({...args,locationId:"clubdance"}).alternativeZone,"clublounge");
 const leisure={locationId:"clubdance",activity:"Свободное время"};
 assert.equal(adjustCityVenueRoutine({...args,routine:leisure,character:guest}).locationId,"clublounge");
 const date={...leisure,meetingId:"confirmed-plan"};
 assert.equal(adjustCityVenueRoutine({...args,routine:date,character:guest}),date);
 assert.doesNotMatch(JSON.stringify(closed),/confirmed-plan/);
 assert.match(context(closed,sofia.id,hour),/проверки звука/);
 assert.equal(context(closed,guestId,hour),"");
 assert.equal(readCityVenueIncidentWitnessPosts(args).length,0);
 const after={...args,cityMs:hour+45*M,realMs:hour+45*M};
 const post=readCityVenueIncidentWitnessPosts(after)[0];
 assert.equal(post.actorId,sofia.id);
 assert.match(post.title,/лаунже/);
 assert.match(readCityVenueIncidentNews(after)[0].text,/снова музыка/);
 assert.ok(readCitySocial({...after,news:true}).posts.some(p=>p.illustration==="nightclub"));
 assert.equal(step(closed,hour+46*M),closed);
 const eve=Date.parse("2027-12-31T22:10:00Z");
 const eveWorld={per_character:{[sofia.id]:pos("clubbar",eve)}};
 assert.equal(step(eveWorld,eve),eveWorld);
});

test("the executor really routes a club walk-in to the lounge during the sound check",()=>{
 const hour=Date.parse("2027-01-16T22:10:00Z");
 const visitor=Array.from({length:120},(_,i)=>({id:"00000000-0000-4000-8000-"+String(i).padStart(12,"0"),name:"Алина",age:31}))
   .find(p=>getCityZoneRoutine(p,new Date(hour))?.locationId==="clubdance");
 assert.ok(visitor);
 const baseline={per_character:{[sofia.id]:pos("clubbar",hour),[visitor.id]:pos("clubbar",hour)}};
 const closed=advanceCityVenueIncidents({world:baseline,worldId,roster:[sofia,visitor],realMs:hour,cityMs:hour});
 const opts={worldId,roster:[visitor],expandedZones:true,cityMs:hour,realMs:hour,lastSimulatedAt:stamp(hour-5*M)};
 const open=advanceLivePublicMovement({...opts,world:baseline});
 assert.equal(open.world.living_world_execution.journeys[visitor.id].toId,"clubdance");
 const diverted=advanceLivePublicMovement({...opts,world:closed});
 assert.equal(diverted.world.living_world_execution.journeys[visitor.id].toId,"clublounge");
 const arrived=advanceLivePublicMovement({...opts,world:diverted.world,cityMs:hour+5*M,realMs:hour+5*M,allowDepart:false});
 assert.equal(arrived.world.per_character[visitor.id].public_location_id,"clublounge");
});
