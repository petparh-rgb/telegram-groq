import test from "node:test";
import assert from "node:assert/strict";
import {chooseLocalSceneOffer,SCENE_OFFER_SLOT_MS} from "../src/city-scene-initiative.js";
const a="12345678-1234-1234-1234-123456789abc",s="22345678-1234-1234-1234-123456789abc";
const t=Date.parse("2026-12-07T12:00:00Z");
const base={worldId:"w",storyId:s,locationId:"cafe",candidates:[{characterId:a,locationId:"cafe"}],roster:[{id:a,name:"Анна",age:30,initiative:10,citySchedule:{schedule_days:[1],schedule_start:0,schedule_end:23,schedule_location:"cafe",schedule_activity:"Свободное время"}}],relations:[{character_id:a,trust:100,tension:0}],world:{per_character:{[a]:{current_mood:"Спокойное"}}},realMs:t,cityMs:t};
function findOffer(){for(let i=0;i<200;i++){const input={...base,realMs:t+i*SCENE_OFFER_SLOT_MS};const offer=chooseLocalSceneOffer(input);if(offer)return {input,offer};}throw Error("Expected eligible offer in sampled slots");}
test("a local scene opportunity is stable within its time slot and does not mutate the world",()=>{
 const {input,offer}=findOffer(),before=JSON.stringify(input);
 assert.equal(offer.characterId,a);assert.equal(offer.storyId,s);assert.equal(offer.locationId,"cafe");
 assert.deepEqual(chooseLocalSceneOffer({...input,realMs:input.realMs+1000}),offer);
 assert.equal(JSON.stringify(input),before);
});
test("no initiative when the candidate is absent, unavailable, unfamiliar or unwilling to socialize",()=>{
 const {input}=findOffer();
 for(const patch of [{blocked:true},{locationId:"home"},{candidates:[]},{candidates:[{characterId:a,locationId:"park"}]},{relations:[]},{relations:[{character_id:a,trust:10,tension:0}]},{relations:[{character_id:a,trust:100,tension:90}]},{roster:[{...input.roster[0],initiative:0}]},{world:{per_character:{[a]:{current_mood:"Устал и раздражён"}}}}]){
  assert.equal(chooseLocalSceneOffer({...input,...patch}),null);
 }
});
