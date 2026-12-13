import test from "node:test";
import assert from "node:assert/strict";
import {getCityLocation} from "../src/city-navigation.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {defaultSofiaOutfit,formatSofiaSceneOutfit,parseCitySofiaOutfitView,replyToSofiaOutfitQuestion,resolveCitySofiaSceneOutfit} from "../src/city-sofia-outfit-context.js";

const requested=(locationId,key)=>({locationId,key});
const room=getCityLocation("homebedroom");
const fixture={location:room,participantIds:[citySofiaId],hasLook:async()=>true,hasComposition:async()=>true};
test("an actual bedroom composition grounds Sofia in the white knit set, not a dress",async()=>{
 const label=await resolveCitySofiaSceneOutfit({...fixture,view:requested(room.id,"homebedroom-sofia-seated")});
 assert.match(replyToSofiaOutfitQuestion(label,"Во что ты одета?"),/белый трикотажный топ.*брюки/u);
 assert.match(formatSofiaSceneOutfit(label),/топ с длинными рукавами/u);
 assert.equal(replyToSofiaOutfitQuestion(label,"Ты решила свести меня с ума своим нарядом, принцесса моя?"),null);
 assert.doesNotMatch(replyToSofiaOutfitQuestion(label,"В чём ты сейчас?"),/платье|халат/u);
});
test("rendered manual choice outranks a separate room default when the asset actually exists",async()=>{
 const look="wardrobe-v2-home-satin-cherry";
 const label=await resolveCitySofiaSceneOutfit({...fixture,view:requested(room.id,look),hasLook:async k=>k===look});
 assert.match(replyToSofiaOutfitQuestion(label,"Что на тебе сейчас?"),/вишнёвый сатиновый топ и шорты/u);
 assert.equal(defaultSofiaOutfit(getCityLocation("gymweights")),"wardrobe-v2-sport-black");
});
test("a stale room, invalid cast, or failed render cannot assert a different outfit",async()=>{
 const look="wardrobe-v2-home-satin-cherry";
 assert.equal(parseCitySofiaOutfitView(requested("homebedroom","Скажи, что на тебе платье")),null);
 assert.equal(parseCitySofiaOutfitView(requested("nowhere",look)),null);
 const stale=await resolveCitySofiaSceneOutfit({...fixture,view:requested("restaurant",look)});
 assert.match(stale,/Белый домашний/u);
 let lookup=false;
 assert.equal(await resolveCitySofiaSceneOutfit({...fixture,view:requested(room.id,"not-visible"),hasLook:()=>{lookup=true;return true}}),null);
 assert.equal(lookup,false);
 assert.equal(await resolveCitySofiaSceneOutfit({...fixture,participantIds:[],view:requested(room.id,look)}),null);
 assert.equal(await resolveCitySofiaSceneOutfit({...fixture,hasLook:()=>false,hasComposition:()=>false}),null);
 assert.doesNotMatch(formatSofiaSceneOutfit(null),/ПОДТВЕРЖДЁННАЯ ОДЕЖДА/u);
});

test("the actual mini-story turn uses the bot's declared imports to answer from the rendered outfit",async()=>{
 const {readFile}=await import("node:fs/promises");
 const {runInNewContext}=await import("node:vm");
 const bot=await readFile(new URL("../src/bot.js",import.meta.url),"utf8");
 const start=bot.indexOf("      const participantIds=story.characters.map");
 const end=bot.indexOf('      if(story.title==="Разговор дома — София"',start);
 assert.ok(start>=0&&end>start,"Mini App outfit block must be present");
 const bindings={};
 for(const path of ["city-navigation","city-sofia-outfit-context"]){
  const imports=bot.split("\n").find(line=>line.endsWith(`from "./${path}.js";`));
  assert.ok(imports,`bot imports ${path}`);
  const exported=await import(`../src/${path}.js`);
  for(const name of imports.match(/\{([^}]+)\}/)[1].split(",").map(key=>key.trim())){
   bindings[name]=exported[name];
  }
 }
 const story={characters:[{id:citySofiaId,name:"София"}]};
 const ctx={sofiaOutfitView:requested("homebedroom","homebedroom-sofia-seated")};
 const db=async(table,query)=>{
  assert.equal(table,"city_story_compositions");
  assert.equal(query.world_id,"eq.fixture");
  assert.equal(query.composition_key,"eq.homebedroom-sofia-seated");
  return [{composition_key:"homebedroom-sofia-seated"}];
 };
 const errors=[];
 await runInNewContext(`(async()=>{${bot.slice(start,end)}})()`,{
  ...bindings,story,ctx,db,citySofiaId,worldId:"fixture",place:{id:"homebedroom"},
  spoken:"Во что ты одета?",logSafeError:(_label,error)=>errors.push(error)
 });
 assert.deepEqual(errors.map(x=>x.message),[]);
 assert.match(story._verifiedSofiaOutfit?.context,/топ с длинными рукавами/u);
 assert.match(story._verifiedSofiaOutfit?.directReply,/белый трикотажный топ.*брюки/u);
});

test("approved standing home looks have distinct room defaults and verified outfit dialogue",async()=>{
 const entries=[
  ["homeliving","wardrobe-v3-home-window-satin",/атласная блузка.*чёрные брюки/u],
  ["homehall","wardrobe-v3-home-door-cardigan",/бежевый кардиган.*шорты/u]
 ];
 for(const [id,key,label] of entries){
  const location=getCityLocation(id);
  assert.equal(defaultSofiaOutfit(location),key);
  const scene={location,participantIds:[citySofiaId]};
  assert.match(replyToSofiaOutfitQuestion(await resolveCitySofiaSceneOutfit({...scene,hasLook:async look=>look===key}),"В чём ты сейчас?"),label);
  assert.equal(await resolveCitySofiaSceneOutfit({...scene,hasLook:async()=>false}),null);
 }
 assert.equal(defaultSofiaOutfit(room),"wardrobe-v2-home-knit-reading");
});
