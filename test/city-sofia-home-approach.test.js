import test from "node:test";
import assert from "node:assert/strict";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";
import {pickArrivalOpening} from "../src/city-npc-arrival.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {readConfirmedPrivatePosition} from "../src/city-private-position.js";
import {planSofiaHomeApproach} from "../src/living-world/sofia-home-approach.js";

const min=60_000,t=Date.parse("2026-12-10T06:35:00Z");
const worldId="test", id=citySofiaId, stamp=n=>new Date(n).toISOString();
const profile={id,name:"София",age:30};
const cfg={worldId,expandedZones:true,cityMs:t,realMs:t,lastSimulatedAt:stamp(t-15*min),roster:[profile]};
const homeConversationPresence={position:{world_id:worldId,location_id:"homekitchen",updated_at:stamp(t-2*min)},
 relation:{character_id:id,trust:75,affection:80,tension:5}};
const state={per_character:{[id]:{private_zone_id:"homebathroom",private_zone_at:stamp(t-10*min),current_activity:"Принимает душ",
 sofia_shower:{startedCityMs:t-10*min,arrivedAt:stamp(t-10*min),clockRevision:null}}}};
const plan=(presence=homeConversationPresence,world=state)=>planSofiaHomeApproach({worldId,world,cityMs:t,realMs:t,presence});
const advance=(world,n,extra={})=>advanceLivePublicMovement({...cfg,world,homeConversationPresence,cityMs:t+n*min,realMs:t+n*min,...extra});
const visitor={characterId:id,name:"София",locationId:"homekitchen",presenceSource:"local_confirmed",initiativeEligible:true};
const open=(world,pos=homeConversationPresence.position,n=10)=>pickArrivalOpening({
 worldId,world,position:pos,locationId:"homekitchen",visitors:[visitor],
 relations:[homeConversationPresence.relation],visibleSince:t-2*min,now:new Date(t+n*min),
});

test("Sofia chooses Max's room instead of the current bathroom objective, travels, and only then starts a conversation",()=>{
 const departure=advance(state,0);
 assert.equal(departure.departures,1);
 assert.deepEqual(departure.world.living_world_execution.journeys[id].householdPath,["homebathroom","home","homekitchen"]);
 assert.equal(departure.world.per_character[id].private_zone_id,null);
 assert.equal(open(departure.world),null);
 assert.equal(advance(departure.world,5).arrivals,0);
 const arrival=advance(departure.world,10);
 assert.equal(arrival.arrivals,1);
 assert.equal(readConfirmedPrivatePosition(arrival.world.per_character[id],new Date(t+10*min))?.locationId,"homekitchen");
 const opening=open(arrival.world);
 assert.equal(opening?.characterId,id);
 assert.match(opening.opening,/Макс.*(?:к тебе|поговорить)/u);
 assert.doesNotMatch(JSON.stringify(arrival.world.living_world_execution.journal),/homebathroom|homekitchen|shower|approach/u);
 assert.equal(open(arrival.world,{...homeConversationPresence.position,updated_at:stamp(t+min)}),null,
  "leaving and coming back does not revive a deliberate opening from the old player position");
 assert.equal(advance(arrival.world,11).departures,0);
 assert.equal(advance(state,0,{allowDepart:false}).departures,0);
});

test("she does not follow Max across worlds, interrupt a shower, pursue a bad mood, or keep repeating",()=>{
 assert.ok(plan());
 for(const altered of [
  {...homeConversationPresence.position,world_id:"elsewhere"},
  {...homeConversationPresence.position,location_id:"homebedroom"},
  {...homeConversationPresence.position,location_id:"cityhall"},
  {...homeConversationPresence.position,updated_at:stamp(t-10_000)},
 ])assert.equal(plan({...homeConversationPresence,position:altered}),null);
 assert.equal(plan({...homeConversationPresence,relation:{trust:15}}),null);
 for(const fields of [
  {current_activity:"Ненадолго зашла в туалет"},
  {current_mood:"устала"},
  {sofia_home_approach_day:Math.floor(t/86_400_000)},
  {sofia_shower:{...state.per_character[id].sofia_shower,startedCityMs:t-min}},
 ])assert.equal(plan(homeConversationPresence,{per_character:{[id]:{...state.per_character[id],...fields}}}),null);
});

test("Sofia can choose to leave the living room for Max's kitchen in the evening, without any shower",()=>{
 const evening=Date.parse("2026-12-10T20:00:00Z");
 const config={...cfg,cityMs:evening,realMs:evening,lastSimulatedAt:stamp(evening-10*min),
   homeConversationPresence:{...homeConversationPresence,position:{...homeConversationPresence.position,updated_at:stamp(evening-2*min)}}};
 const world={per_character:{[id]:{private_zone_id:"homeliving",private_zone_at:stamp(evening-6*min),current_activity:"Читает книгу"}}};
 const departure=advanceLivePublicMovement({...config,world});
 assert.equal(departure.departures,1);
 assert.deepEqual(departure.world.living_world_execution.journeys[id].householdPath,["homeliving","home","homekitchen"]);
 const arrive=advanceLivePublicMovement({...config,world:departure.world,cityMs:evening+10*min,realMs:evening+10*min});
 assert.equal(arrive.arrivals,1);
 assert.equal(arrive.world.per_character[id].private_zone_id,"homekitchen");
 assert.equal(arrive.world.per_character[id].sofia_shower,null);
 assert.equal(pickArrivalOpening({worldId,world:arrive.world,position:config.homeConversationPresence.position,
   locationId:"homekitchen",visitors:[visitor],relations:[homeConversationPresence.relation],visibleSince:evening-2*min,
   now:new Date(evening+10*min)})?.characterId,id);
});

test("an ordinary approach still needs a different known room and Sofia to be free",()=>{
 const revise=(locationId,activity)=>({per_character:{[id]:{private_zone_id:locationId,private_zone_at:stamp(t-10*min),current_activity:activity}}});
 assert.ok(plan(homeConversationPresence,revise("homeliving","Читает книгу")));
 assert.equal(plan(homeConversationPresence,revise("homebedroom","Спит")),null);
 assert.equal(plan(homeConversationPresence,revise("homekitchen","Читает книгу")),null);
 assert.equal(plan(homeConversationPresence,revise("homebathroom","Ненадолго зашла в туалет")),null);
 assert.equal(plan(homeConversationPresence,revise(undefined,"Читает книгу")),null);
});

test("a background checkpoint keeps fresh room evidence private, without renewing it after a move",async t=>{
 const {createWorldLifeSystem}=await import("../src/world-life.js");
 const at=Date.parse("2026-12-21T14:00:00Z");
 t.mock.method(Date,"now",()=>at);
 const day=Math.floor(at/86400000),arrival=stamp(at-min);
 const checkpoint=async (person,report={})=>{
  const errors=[];
  let row={world_id:worldId,last_simulated_at:stamp(at-180*min),world_state:{per_character:{[id]:person}}};
  const worker=createWorldLifeSystem({
   db:async(table,query,method,body)=>{
    if(table==="bot_chat_state")return [{chat_id:"123",active_story_id:null}];
    if(table==="bot_world_accounts")return [{world_id:worldId}];
    if(table==="bot_world_states"){
     if(method==="PATCH")row={...row,...structuredClone(body)};
     return [structuredClone(row)];
    }
    return [];
   },
   loadWorldCharacters:async()=>[profile],withChatLock:async(_,f)=>f(),
   logger:{log(){},warn(){},error(...e){errors.push(e);}},
   groq:{chat:{completions:{create:async input=>{
    assert.doesNotMatch(JSON.stringify(input.messages),/city_npc_home_arrival|sofia_home_approach_day|sofia_shower/u);
    return {choices:[{message:{content:JSON.stringify({events:[],per_character:report})}}]};
   }}}},
  });
  await worker.tick();
  assert.deepEqual(errors,[]);
  assert.equal(row.last_simulated_at,stamp(at));
  return row.world_state.per_character[id];
 };
 const person={private_zone_id:"homekitchen",private_zone_at:arrival,sofia_home_approach_day:day,
  city_npc_home_arrival:{locationId:"homekitchen",intent:"sofia_home_approach",at:arrival,playerAt:stamp(at-5*min)}};
 const preserved=await checkpoint(person);
 assert.deepEqual(preserved.city_npc_home_arrival,person.city_npc_home_arrival);
 assert.equal(preserved.sofia_home_approach_day,day);
 const moved=await checkpoint(person,{[id]:{public_location_id:"park"}});
 assert.equal(moved.city_npc_home_arrival,undefined);
 assert.equal(moved.sofia_home_approach_day,day);
 const shower={...state.per_character[id],private_zone_at:stamp(at-7*min),
  sofia_shower:{clockRevision:null,startedCityMs:at-7*min,arrivedAt:stamp(at-7*min)}};
 assert.deepEqual((await checkpoint(shower)).sofia_shower,shower.sofia_shower);
 const expired={...shower,sofia_shower:{...shower.sofia_shower,startedCityMs:at-45*min}};
 assert.equal((await checkpoint(expired)).sofia_shower,undefined);
});
