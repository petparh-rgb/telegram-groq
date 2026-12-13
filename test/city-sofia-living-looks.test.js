import test from "node:test";
import assert from "node:assert/strict";
import {getCityLocation} from "../src/city-navigation.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {chooseSofiaLivingComposition,sofiaLivingLooks,sofiaLivingRoom} from "../src/city-sofia-living-looks.js";
import {cityCompositionCast,cityCompositionRoom} from "../src/city-story-compositions.js";
import {resolveCitySceneOutfits,replyToCitySceneOutfitQuestion} from "../src/city-scene-outfits.js";
import {readCityStoryStage} from "../src/city-story-stage.js";

const keys=Object.keys(sofiaLivingLooks);
test("living room rotation stays stable, keeps defaults, and visits every view",()=>{
 const counts=new Map();
 for(let i=0;i<256;i++){
   const id="00000000-0000-4000-8000-"+i.toString(16).padStart(12,"0");
   const key=chooseSofiaLivingComposition(id,keys);
   assert.equal(key,chooseSofiaLivingComposition(id,keys));
   const matching=sofiaLivingLooks[key]?.[0]==="home-monochrome";
   assert.equal(chooseSofiaLivingComposition(id,keys,"stand"),matching?keys[1]:key);
   assert.equal(chooseSofiaLivingComposition(id,keys,"sit"),matching?keys[0]:key);
   assert.equal(chooseSofiaLivingComposition(id,keys,"arbitrary"),key);
   counts.set(key,(counts.get(key)||0)+1);
 }
 assert.equal(counts.size,7);
 assert.ok(counts.get(null)>90&&counts.get(null)<170);
 assert.ok(counts.get(keys[0])+counts.get(keys[1])>36);
 for(const key of keys){
   assert.equal(cityCompositionRoom(key),sofiaLivingRoom);
   assert.deepEqual(cityCompositionCast(key),[citySofiaId]);
 }
});

test("both monochrome photos report one outfit, gated by the real decoded composition",async()=>{
 const characters=[{id:citySofiaId,name:"София"}];
 const get=(composition,room=sofiaLivingRoom,has=true)=>resolveCitySceneOutfits({
  location:getCityLocation(room),view:{locationId:room,composition,people:[]},
  characters,hasComposition:async()=>has,
 });
 const one=await get(keys[0]);const two=await get(keys[1]);
 assert.equal(one[0].outfitId,two[0].outfitId);
 assert.match(replyToCitySceneOutfitQuestion(two,citySofiaId,"Во что ты одета?"),/чёрные кожаные шорты/u);
 assert.equal(await get(keys[0],"homebedroom"),null);
 assert.equal(await get(keys[0],sofiaLivingRoom,false),null);
});

test("visible living room composition requires active story, exact room and solo cast",async()=>{
 const worldId="world",storyId="story",chatId="chat",key=keys[0];
 const bytes=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(24)]);
 let room=sofiaLivingRoom,cast=[citySofiaId],active=true;
 const db=async(table)=>{
  if(table==="stories")return [{id:storyId,world_id:worldId,chat_id:chatId,title:"Разговор дома — София",scene:"Локация: Гостиная."}];
  if(table==="bot_city_positions")return [{world_id:worldId,location_id:room}];
  if(table==="story_characters")return cast.map(character_id=>({story_id:storyId,character_id}));
  if(table==="city_story_compositions")return [{world_id:worldId,composition_key:key,data_base64:bytes.toString("base64")}];
  return [];
 };
 const read=()=>readCityStoryStage({db,worldId,storyId,chatId,readActiveId:()=>active?storyId:null,requestedComposition:key,readBackdrop:async()=>({contentType:"image/png",bytes})});
 assert.equal((await read()).composition,key);
 cast.push("another");assert.equal((await read()).composition,undefined);
 cast.pop();room="homebedroom";assert.equal((await read()).composition,undefined);
 active=false;assert.equal((await read()).composition,undefined);
});
