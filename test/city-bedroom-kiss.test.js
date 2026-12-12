import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {cityArtemId,sofiaArtemKissBedroom,sofiaArtemLeanBedroom,sofiaArtemKneelBedroom} from "../src/city-story-compositions.js";
import {detectBedroomMoment,readBedroomMomentCue} from "../src/city-bedroom-kiss.js";

const max=content=>({role:"user",character_id:null,content});
const npc=(character_id,content)=>({role:"assistant",character_id,content});
test("approved characters or Max can narrate an actual action, not an invitation or another kiss",()=>{
 assert.equal(detectBedroomMoment(max("*София и Артём целуются.*")),sofiaArtemKissBedroom);
 assert.equal(detectBedroomMoment(npc(citySofiaId,"*Целую Артёма.*")),sofiaArtemKissBedroom);
 assert.equal(detectBedroomMoment(npc(cityArtemId,"Я целую Софию.")),sofiaArtemKissBedroom);
 assert.equal(detectBedroomMoment(max("*София лежит на кровати, Артём наклоняется к ней.*")),sofiaArtemLeanBedroom);
 assert.equal(detectBedroomMoment(npc(citySofiaId,"Опускаюсь на колени перед Артёмом.")),sofiaArtemKneelBedroom);
 for(const text of ["София и Артём целуются?","Если София и Артём целуются","Поцелуй","София целует Макса",
 "София не целует Артёма","Вчера София и Артём целовались","София целует Артёма в щёку",
 "Макс читает «София и Артём целуются»","В прошлой сцене София и Артём поцеловались."]){
  assert.equal(detectBedroomMoment(max(text)),null,text);
 }
 assert.equal(detectBedroomMoment(npc("unrelated","София и Артём целуются")),null);
});

test("only a saved Max turn or delivered reply in the current bedroom can change the picture",async()=>{
 const worldId="w",storyId="s",roomAt="2026-12-11T12:00:00Z",created_at="2026-12-11T12:01:00Z",delivered_at="2026-12-11T12:02:00Z";
 const args={worldId,storyId,position:{world_id:worldId,location_id:"homebedroom",updated_at:roomAt},
 participantIds:[citySofiaId,cityArtemId],now:Date.parse("2026-12-11T12:05:00Z")};
 const row={...npc(cityArtemId,"Я целую Софию."),story_id:storyId,created_at,delivered_at,mini_reply_to_turn_id:"42"};
 const withRows=(rows,more={})=>readBedroomMomentCue({...args,...more,db:async(table,query)=>{
  assert.equal(table,"messages");assert.equal(query.story_id,"eq.s");assert.equal(query.limit,"12");return rows;
 }});
 assert.equal(await withRows([row]),sofiaArtemKissBedroom);
 assert.equal(await withRows([{...row,delivered_at:null}]),null);
 assert.equal(await withRows([{...row,story_id:"old-story"}]),null);
 assert.equal(await withRows([{...row,created_at:"2026-12-11T10:01:00Z"}]),null);
 assert.equal(await withRows([row],{participantIds:[...args.participantIds,"guest"]}),false);
 assert.equal(await withRows([row],{position:{...args.position,location_id:"homehall"}}),false);
 assert.equal(await withRows([{...row,...max("София опустилась на колени перед Артёмом."),mini_story_turn:true},row]),sofiaArtemKneelBedroom);
 assert.equal(await withRows([{...row,...max("Артём отстраняется от Софии."),mini_story_turn:true},row]),null);
});

test("the private backdrop independently requires the saved action before reading the frame",async()=>{
 const {readCityStoryStage}=await import("../src/city-story-stage.js");
 const worldId="w",storyId="s",roomAt=new Date(Date.now()-10000).toISOString();
 const created_at=new Date(Date.now()-5000).toISOString();
 let cue=false,reads=0;
 const db=async(table)=>{
  if(table==="stories")return [{id:storyId,world_id:worldId,chat_id:"c",title:"Разговор дома — София",scene:"Локация: Спальня."}];
  if(table==="bot_city_positions")return [{world_id:worldId,location_id:"homebedroom",updated_at:roomAt}];
  if(table==="story_characters")return [citySofiaId,cityArtemId].map(character_id=>({story_id:storyId,character_id}));
  if(table==="messages")return cue?[{...max("София и Артём целуются."),story_id:storyId,created_at,mini_story_turn:true}]:[];
  if(table==="city_story_compositions"){reads++;return [];}
  assert.fail(table);
 };
 const fallback={bytes:Buffer.from("neutral")};
 const load=()=>readCityStoryStage({db,worldId,storyId,chatId:"c",expectedLocationId:"homebedroom",
 requestedComposition:sofiaArtemKissBedroom,readActiveId:()=>storyId,readBackdrop:()=>fallback});
 assert.equal(await load(),fallback);
 assert.equal(reads,0);
 cue=true;
 assert.equal(await load(),fallback);
 assert.equal(reads,1);
});
