import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {newStoryAdultFields, ownerAdultDefault, parseAdultModeArgument, writeActiveAdultMode} from "../src/story-adult-mode.js";

test("the new default is private-owner scoped and an explicit mode wins", () => {
  assert.equal(ownerAdultDefault("true",true),true);
  assert.equal(ownerAdultDefault("true",false),false);
  assert.equal(ownerAdultDefault("false",true),false);
  assert.deepEqual(newStoryAdultFields(true),{adult_mode:true,profanity_level:"moderate",adult_scene_style:"auto"});
  assert.deepEqual(newStoryAdultFields(true,false),{adult_mode:false,profanity_level:null,adult_scene_style:null});
  assert.equal(newStoryAdultFields(false,true,{style:"natural"}).adult_scene_style,"natural");
  assert.equal(parseAdultModeArgument(" off "),false);
  assert.equal(parseAdultModeArgument(""),true);
  assert.equal(parseAdultModeArgument("another-story-id"),null);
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

test("Telegram, city, Mini App, and phone handoff all use the same default safely",()=>{
  const s=readFileSync(new URL("../src/bot.js",import.meta.url),"utf8");
  assert.equal((s.match(/insert\("stories",\s*\{/g)||[]).length,5);
  assert.equal((s.match(/\.\.\.newStoryAdultFields\(/g)||[]).length,5);
  assert.match(s,/isPrivateCityUser\(ctx\) && newOwnerStoryAdultDefault\(ctx\.chat\.id\)[\s\S]{1,140}adultMode = true/);
  assert.match(s,/ownerDefault\) keyboard\.row\(\)\.text\("Обычный режим", "adult_no"\)/);
  assert.match(s,/bot\.command\("adult", async ctx => \{\n  if \(!isPrivateCityUser\(ctx\)\) return;/);
});
