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
