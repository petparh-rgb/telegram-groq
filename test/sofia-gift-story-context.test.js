import test from "node:test";
import assert from "node:assert/strict";
import {birthdayCarGiftReply,describeStoryCarGift,sofiaAcceptedStoryCar} from "../src/living-world/sofia-gift-story-context.js";
import {conversationGiftEvidence} from "../src/living-world/live-gift.js";
const id="a68131a1-65b5-4fcc-a948-6ac7bc136c70",storyId="32345678-1234-1234-1234-123456789abc",worldId="w",turnAt=1800000000000;
const gift={id:"g",status:"accepted",assetId:"car",toId:id,fromId:"max",resolvedRealAt:turnAt-60000,
  resolutionKey:conversationGiftEvidence(worldId,{type:"story",id:storyId},"g")};
const fixture={world:{living_world_finance_player_id:"max",living_world_city_inventory:{worldId,assetGifts:[gift],assets:[{id:"car",ownerId:id,sku:"car_luxury"}]}},worldId,storyId,sofiaId:id,turnAt};
test("verifiable local present follows the exact user example instead of yesterday's phone dialogue",()=>{
 const car=sofiaAcceptedStoryCar(fixture);
 assert.match(describeStoryCarGift(car),/София уже взяла ключи/);
 const words="На пореовке. Это тебе на день рождения. Решил заранее подарить";
 assert.match(birthdayCarGiftReply(car,words,turnAt),/Зай, спасибо/);
 assert.equal(birthdayCarGiftReply(car,words,turnAt,true),null);
 assert.equal(birthdayCarGiftReply(car,"Когда у тебя день рождения?",turnAt),null);
 assert.equal(birthdayCarGiftReply(car,words,turnAt+3*3600000),null);
 const late=sofiaAcceptedStoryCar({...fixture,turnAt:turnAt+3*3600000});
 assert.deepEqual(late,car);
 assert.match(describeStoryCarGift(late),/даритель — Макс, получатель — София/);
 const owned=fixture.world.living_world_city_inventory;
 assert.equal(sofiaAcceptedStoryCar({...fixture,world:{...fixture.world,living_world_city_inventory:{...owned,assets:[{...owned.assets[0],ownerId:"other"}]}}}),null);
 assert.equal(sofiaAcceptedStoryCar({...fixture,storyId:id}),null);
 assert.equal(sofiaAcceptedStoryCar({...fixture,turnAt:turnAt-120000}),null);
});
