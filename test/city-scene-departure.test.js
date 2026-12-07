import test from "node:test";
import assert from "node:assert/strict";
import {chooseSceneDepartureOffer,SCENE_DEPARTURE_SLOT_MS} from "../src/city-scene-departure.js";
const a="12345678-1234-1234-1234-123456789abc",b="22345678-1234-1234-1234-123456789abc",s="32345678-1234-1234-1234-123456789abc";
const t=Date.parse("2026-12-07T12:00:00Z");
function seed(i=0){
 const realMs=t+i*SCENE_DEPARTURE_SLOT_MS,at=new Date(realMs).toISOString();
 return {story:{id:s,chat_id:"123",world_id:"w",adult_mode:false},chatId:"123",worldId:"w",activeId:s,storyState:{active:true,occupiedIds:[a,b]},currentId:"cafe",realMs,cityMs:t,roster:[{id:a,name:"Анна",age:30},{id:b,name:"Марк",age:31}],world:{per_character:{[a]:{public_location_id:"cafe",public_location_at:at,current_mood:"Усталость, хочет отдохнуть"},[b]:{public_location_id:"cafe",public_location_at:at,current_mood:"Спокойное"}}}};
}
function eligible(){for(let i=0;i<200;i++){const input=seed(i),offer=chooseSceneDepartureOffer(input);if(offer)return {input,offer};}throw Error("Expected departure offer");}
test("a departure intention is stable, scoped and read-only",()=>{
 const {input,offer}=eligible(),snapshot=JSON.stringify(input);
 assert.equal(offer.storyId,s);assert.equal(offer.locationId,"cafe");assert.ok([a,b].includes(offer.characterId));
 assert.deepEqual(chooseSceneDepartureOffer({...input,realMs:input.realMs+1000}),offer);
 assert.equal(JSON.stringify(input),snapshot);
});
test("no departure proposal for the last participant or uncertain or blocked scene",()=>{
 const {input}=eligible();
 for(const patch of [{storyState:{active:true,occupiedIds:[a]}},{storyState:{active:true,occupiedIds:[a,b],uncertain:true}},{blocked:true},{chatId:"999"},{currentId:"home"},{story:{...input.story,adult_mode:true}}]){
  assert.equal(chooseSceneDepartureOffer({...input,...patch}),null);
 }
});
test("all participants must have current exact public observations",()=>{
 const {input}=eligible();
 for(const patch of [{public_location_id:"park"},{public_location_at:new Date(input.realMs-7200001).toISOString()},{living_world_trip_id:"trip"},{shared_home_at:new Date(input.realMs).toISOString()},{private_zone_id:"homehall"}]){
  assert.equal(chooseSceneDepartureOffer({...input,world:{per_character:{...input.world.per_character,[b]:{...input.world.per_character[b],...patch}}}}),null);
 }
});
