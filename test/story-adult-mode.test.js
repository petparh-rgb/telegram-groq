import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {readFileSync} from "node:fs";
import {newStoryAdultFields, ownerAdultDefault, writeActiveAdultMode} from "../src/story-adult-mode.js";

test("the new default is private-owner scoped and an explicit mode wins", () => {
  assert.equal(ownerAdultDefault("true",true),true);
  assert.equal(ownerAdultDefault("true",false),false);
  assert.equal(ownerAdultDefault("false",true),false);
  assert.deepEqual(newStoryAdultFields(true),{adult_mode:true,profanity_level:"moderate",adult_scene_style:"auto"});
  assert.deepEqual(newStoryAdultFields(true,false),{adult_mode:false,profanity_level:null,adult_scene_style:null});
  assert.equal(newStoryAdultFields(false,true,{style:"natural"}).adult_scene_style,"natural");
});

test("only the current owned story can be updated; no implicit selection of archived stories",async()=>{
  const base={ id:"s", chat_id:"1", world_id:"world", adult_mode:false, profanity_level:"mild", adult_scene_style:"natural" };
  const writes=[];
  const opts={chatId:1,enabled:true,getActiveId:async()=>"s",loadStory:async()=>base,
    patch:async(story,body)=>{writes.push({story,body});return [{id:"s",adult_mode:body.adult_mode}];}};
  assert.equal((await writeActiveAdultMode({...opts,getActiveId:async()=>null,loadStory:async()=>assert.fail()})).status,"no_story");
  assert.equal((await writeActiveAdultMode({...opts,chatId:2})).status,"no_story");
  assert.equal((await writeActiveAdultMode({...opts,enabled:false})).status,"unchanged");
  assert.equal(writes.length,0);
  const updated=await writeActiveAdultMode(opts);
  assert.equal(updated.status,"changed");
  assert.deepEqual(writes[0].body,{adult_mode:true,profanity_level:"mild",adult_scene_style:"natural"});
  await writeActiveAdultMode({...opts,enabled:false,loadStory:async()=>updated.story});
  assert.deepEqual(writes[1].body,{adult_mode:false},"switching off preserves separately stored style settings");
  await assert.rejects(writeActiveAdultMode({...opts,patch:async()=>[]}),/Unconfirmed/);
});

test("the Mini App toggle is bound to the active story and blocked during a pending turn",()=>{
  const s=readFileSync(new URL("../src/bot.js",import.meta.url),"utf8");
  const handler=s.slice(s.indexOf('if(action==="set_adult_mode")'),s.indexOf('if(activeId&&["invite"'));
  assert.match(handler,/String\(activeId\|\|""\)!==payload.id/);
  assert.match(handler,/getPendingMiniTurn\(activeId\)/);
  assert.match(handler,/String\(story.world_id\)===String\(worldId\)/);
  assert.match(s,/newStoryAdultFields\(miniApp && miniStoryAdultDefault\(chatId\), undefined, \{characters:\[character\]\}\)/);
  assert.match(s,/newStoryAdultFields\(miniStoryAdultDefault\(chatId\), adultMode, \{characters\}\)/);
  assert.doesNotMatch(s,/bot.command\("adult",/);
});

test("an adult scene defaults to Sofia's register only when she is the sole character",()=>{
 const sofia={id:citySofiaId,name:"София",age:27};
 const alone={characters:[sofia]};
 assert.deepEqual(newStoryAdultFields(true,undefined,alone),{adult_mode:true,profanity_level:"strong",adult_scene_style:"vulgar"});
 assert.equal(newStoryAdultFields(true,false,alone).profanity_level,null);
 assert.equal(newStoryAdultFields(true,undefined,{characters:[sofia,{name:"Анна",age:27}]}).profanity_level,"moderate");
});
