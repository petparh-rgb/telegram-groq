import test from "node:test";
import assert from "node:assert/strict";
import {pickArrivalOpening} from "../src/city-npc-arrival.js";

const actor="11111111-1111-4111-8111-111111111111", arrival=Date.parse("2026-12-10T07:34:00Z");
const iso=x=>new Date(x).toISOString();
const now=new Date(arrival+10000);
const visitor={name:"София",characterId:actor,locationId:"cafe",presenceSource:"observed",initiativeEligible:true};
const relations=[{character_id:actor,trust:95,affection:90,tension:0}];
const publicPerson={public_location_id:"cafe",public_location_at:iso(arrival),current_mood:"радостно",
 public_movement:{fromId:"center",toId:"cafe",fromAt:iso(arrival-600000),toAt:iso(arrival)}};
const homePerson={private_zone_id:"homekitchen",private_zone_at:iso(arrival),current_mood:"радостно",
 city_npc_home_arrival:{locationId:"homekitchen",at:iso(arrival)}};
function fixture({home=false}={}){
 for(let i=0;i<256;i++){
  const worldId="test-"+i, locationId=home?"homekitchen":"cafe";
  const position={world_id:worldId,location_id:locationId,updated_at:iso(arrival-3600000)};
  const world={per_character:{[actor]:home?homePerson:publicPerson}};
  const options={worldId,world,position,locationId,visitors:[home?{...visitor,locationId,presenceSource:"local_confirmed"}:visitor],
   relations,now,visibleSince:arrival-1800000};
  if(pickArrivalOpening(options))return options;
 }
 throw new Error("No deterministic initiative result");
}
test("only a new exact arrival after Max was there can produce a durable opener key",()=>{
 const f=fixture(), candidate=pickArrivalOpening(f);
 assert.match(candidate.eventKey,/^[a-f0-9]{64}$/);
 assert.match(candidate.opening,/Макс/);
 assert.equal(pickArrivalOpening({...f,now:new Date(arrival+20000)}).eventKey,candidate.eventKey);
 for(const patch of [
  {blocked:true},{now:new Date(arrival+181000)},{visibleSince:arrival+1},
  {position:{...f.position,updated_at:iso(arrival+1)}},{position:{...f.position,location_id:"center"}},
  {relations:[{...relations[0],tension:85}]},{visitors:[{...visitor,presenceSource:"schedule"}]},
  {visitors:[{...visitor,locationId:"cafewindow"}]},
  {world:{per_character:{[actor]:{...publicPerson,public_movement:null}}}},
 ])assert.equal(pickArrivalOpening({...f,...patch}),null);
});
test("a recent public observation alone and a home schedule do not invent an arrival",()=>{
 const f=fixture({home:true}),candidate=pickArrivalOpening(f);
 assert.match(candidate.opening,/Макс/);
 assert.equal(candidate.location.id,"homekitchen");
 for(const bad of [{...homePerson,city_npc_home_arrival:null},{...homePerson,private_zone_id:"homeliving"},
   {...homePerson,city_npc_home_arrival:{...homePerson.city_npc_home_arrival,locationId:"homeliving"}}]){
    assert.equal(pickArrivalOpening({...f,world:{per_character:{[actor]:bad}}}),null);
 }
});
