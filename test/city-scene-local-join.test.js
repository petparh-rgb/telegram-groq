import test from "node:test";
import assert from "node:assert/strict";
import {nearbySceneJoinCandidates} from "../src/city-scene-local-join.js";
const a="12345678-1234-1234-1234-123456789abc",b="22345678-1234-1234-1234-123456789abc",c="32345678-1234-1234-1234-123456789abc",s="42345678-1234-1234-1234-123456789abc";
const t=Date.parse("2026-12-07T12:00:00Z"),at=new Date(t).toISOString();
const seed=()=>({story:{id:s,chat_id:"123",world_id:"w",adult_mode:false},chatId:"123",worldId:"w",activeId:s,storyState:{active:true,occupiedIds:[a]},currentId:"cafe",realMs:t,cityMs:t,roster:[{id:a,name:"Алина",age:26},{id:b,name:"Марк",age:30},{id:c,name:"Роман",age:32}],world:{per_character:{[a]:{public_location_id:"cafe",public_location_at:at},[b]:{public_location_id:"cafe",public_location_at:at},[c]:{public_location_id:"park",public_location_at:at}}}});
test("nearby join lists only fresh exact nonmember positions",()=>{
 const input=seed(),snapshot=JSON.stringify(input);
 assert.deepEqual(nearbySceneJoinCandidates(input),[{characterId:b,locationId:"cafe"}]);
 assert.equal(JSON.stringify(input),snapshot);
});
test("reject candidate with stale, private, home, transit or missing observation",()=>{
 for(const patch of [{public_location_at:new Date(t-7200001).toISOString()},{private_zone_id:"homehall"},{shared_home_at:at},{living_world_trip_id:"lw-1"},{public_location_id:null},{public_location_id:"cafecounter"}]){
  const input=seed();Object.assign(input.world.per_character[b],patch);assert.deepEqual(nearbySceneJoinCandidates(input),[]);
 }
});
test("entire current group must be co-located and story scope confirmed",()=>{
 for(const patch of [{chatId:"456"},{worldId:"other"},{currentId:"home"},{blocked:true},{story:{...seed().story,adult_mode:true}},{storyState:{active:true,uncertain:true,occupiedIds:[a]}},{storyState:{active:true,occupiedIds:[a,c]}}]){
  assert.deepEqual(nearbySceneJoinCandidates({...seed(),...patch}),[]);
 }
});
test("no admission from schedule, occupied trip, invalid roster or pending clock",()=>{
 const input=seed();
 input.world.per_character[b].public_location_id=null;
 input.roster[1].citySchedule={schedule_location:"cafe",schedule_start:9,schedule_end:18,schedule_days:[1]};
 assert.deepEqual(nearbySceneJoinCandidates(input),[]);
 for(const patch of [{world:{...seed().world,pending_incoming_call:{}}},{roster:seed().roster.map(p=>p.id===b?{...p,age:17}:p)},{world:{...seed().world,living_world_execution:{journeys:{[b]:{id:"lw-1"}}}}}]){
  assert.deepEqual(nearbySceneJoinCandidates({...seed(),...patch}),[]);
 }
});
test("an observed Sofia can join in the morning, but her schedule alone never suffices",()=>{
 const input=seed();
 input.roster[1].name="София";
 input.cityMs=Date.parse("2026-12-07T08:30:00Z");
 assert.deepEqual(nearbySceneJoinCandidates(input),[{characterId:b,locationId:"cafe"}]);
 delete input.world.per_character[b].public_location_at;
 assert.deepEqual(nearbySceneJoinCandidates(input),[]);
});
