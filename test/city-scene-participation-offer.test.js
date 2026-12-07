import test from "node:test";
import assert from "node:assert/strict";
import {chooseParticipationOffer} from "../src/city-scene-participation-offer.js";
const s="12345678-1234-1234-1234-123456789abc",w="22345678-1234-1234-1234-123456789abc",a="32345678-1234-1234-1234-123456789abc",b="42345678-1234-1234-1234-123456789abc",c="52345678-1234-1234-1234-123456789abc";
const t=Date.parse("2026-12-07T12:00:00Z");
function seed(i=0){
 const realMs=t+i*1800000,at=new Date(realMs).toISOString();
 const profile=id=>({id,name:"Житель "+id[0],age:30,initiative:10,citySchedule:{schedule_days:[1],schedule_start:0,schedule_end:23,schedule_location:"cafecounter",schedule_activity:"Свободное время"}});
 const snapshot={story:{id:s,chat_id:"123",world_id:w,adult_mode:false},chatId:"123",worldId:w,activeId:s,storyState:{active:true,occupiedIds:[a,b]},currentId:"cafe",world:{per_character:Object.fromEntries([a,b,c].map(id=>[id,{public_location_id:"cafe",public_location_at:at,current_mood:"Спокойное"}]))},roster:[a,b,c].map(profile),ledger:new Map([[a,[{source:"initial",joinedMessageId:null,leftMessageId:null}]],[b,[{source:"initial",joinedMessageId:null,leftMessageId:null}]],[c,[{source:"initial",joinedMessageId:null,leftMessageId:"31"}]]]),lastId:"52",currentCursor:"52",expectedIds:[a,b],realMs,blocked:false};
 return {snapshot,actions:[{characterId:a,action:"leave_scene"},{characterId:c,action:"return_scene"}],messages:[{id:"31",created_at:new Date(realMs-3600000).toISOString()}],relations:[{character_id:c,trust:100,tension:0}],cityMs:t};
}
function find(action){for(let i=0;i<200;i++){const input=seed(i);if(action==="leave_scene"){input.snapshot.world.per_character[a].current_mood="Устал, хочет отдохнуть";input.actions=input.actions.slice(0,1);}else input.actions=input.actions.slice(1);const offer=chooseParticipationOffer(input);if(offer?.action===action)return {input,offer};}throw Error("Expected eligible offer");}
test("a former participant can suggest return only after a confirmed cooldown",()=>{
 const {input,offer}=find("return_scene");
 assert.equal(offer.characterId,c);assert.equal(offer.reason,"resume_conversation");
 assert.deepEqual(chooseParticipationOffer({...input,snapshot:{...input.snapshot,realMs:input.snapshot.realMs+1000}}),offer);
 for(const messages of [[],[{id:"31",created_at:new Date(input.snapshot.realMs-1000).toISOString()}]])assert.equal(chooseParticipationOffer({...input,messages}),null);
 assert.equal(chooseParticipationOffer({...input,relations:[]}),null);
});
test("departure proposal is read-only and requires a real eligible action",()=>{
 const {input,offer}=find("leave_scene");
 const before=JSON.stringify({...input,snapshot:{...input.snapshot,ledger:[...input.snapshot.ledger]}});
 assert.equal(offer.characterId,a);assert.equal(offer.reason,"rest");
 assert.equal(chooseParticipationOffer({...input,actions:[]}),null);
 assert.equal(JSON.stringify({...input,snapshot:{...input.snapshot,ledger:[...input.snapshot.ledger]}}),before);
});
test("stale positions, changed history, pending call and blocked scene suppress offers",()=>{
 const {input}=find("return_scene");
 for(const patch of [{currentCursor:"53"},{blocked:true},{world:{...input.snapshot.world,pending_incoming_call:{}}},{expectedIds:[a]}])assert.equal(chooseParticipationOffer({...input,snapshot:{...input.snapshot,...patch}}),null);
 input.snapshot.world.per_character[c].public_location_id="park";
 assert.equal(chooseParticipationOffer(input),null);
});
