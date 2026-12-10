import test from "node:test";
import assert from "node:assert/strict";
import {advanceLivePublicMovement,projectOwnedCarTraffic} from "../src/living-world/live-executor.js";
import {applyCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {applyCarGift,readAssetRegistry} from "../src/living-world/property-assets.js";
import {formatSofiaGiftImpact,planSofiaGiftCarPickup} from "../src/living-world/sofia-gift-impact.js";
import {buildFinancialRelationshipContext} from "../src/living-world/financial-relationship-context.js";
import {isPublicMovementLocation} from "../src/city-world-location.js";
const t=Date.parse("2026-12-10T19:05:00Z"),M=60000,worldId="gift-city";
const sofia={id:"sofia",name:"София",age:28},max={id:"max",name:"Макс",age:32},alina={id:"alina",name:"Алина",age:28};
const characters=[sofia,max,alina];
const apply=(world,revision,action,payload,n)=>applyCommercePhoneAction({
 world,worldId,characters,cityMs:t+n,realMs:t+n,confirmedLocationId:"center",request:{revision,action,payload}
});
function purchased(){
 const cap=apply({},0,"imba",{},-10*M),buy=apply(cap.world,1,"buy",{storeId:"online_auto",lines:[{sku:"car_luxury",quantity:1}]},-9*M);
 assert.equal(buy.ok,true);
 return buy.world;
}
function given(status="accepted"){
 const world=purchased(),state=world.living_world_city_inventory,a=state.assets[0];
 const offer=applyCarGift(state,{actorId:"max",recipientId:"sofia",assetId:a.id,action:"offer",cityMs:t-8*M,realMs:t-8*M,confirmedLocationId:"homehall"});
 assert.equal(offer.ok,true);
 const giftId=offer.state.assetGifts[0].id;
 if(status==="pending")return {...world,living_world_city_inventory:offer.state};
 const reply=applyCarGift(offer.state,{actorId:"sofia",giftId,action:status==="accepted"?"accept":"decline",cityMs:t-7*M,realMs:t-7*M});
 assert.equal(reply.ok,true);
 return {...world,living_world_city_inventory:reply.state};
}
const memoryArgs=(world,character=sofia,n=0)=>({world,worldId,character,characters,cityMs:t+n*M,realMs:t+n*M});

test("only confirmed, owned, available gifted car can justify a bounded walk toward its real parking node",()=>{
 const check=(world,extra={})=>planSofiaGiftCarPickup({
   world,ledger:readAssetRegistry(world.living_world_city_inventory,worldId,t,t),
   character:sofia,fromId:"resyard",toId:"restaurant",cityMs:t,allowed:isPublicMovementLocation,planStillFits:()=>true,...extra
 });
 assert.equal(check(purchased()),null);
 assert.equal(check(given("pending")),null);
 assert.equal(check(given("declined")),null);
 assert.equal(check(given()),"residential");
 assert.equal(check(given(),{character:alina}),null);
 assert.equal(check(given(),{fromId:"officework"}),null);
 assert.equal(check(given(),{planStillFits:()=>false}),null);
 assert.equal(check(given(),{toId:"homebedroom"}),null);
 assert.equal(check(given(),{allowed:id=>id!=="resparking"&&isPublicMovementLocation(id)}),null);
});

test("a gifted car is actually driven and parked during Sofia's ordinary outing; personal memory distinguishes plan and fact",()=>{
 const stamp=new Date(t).toISOString();
 let world={...given(),per_character:{sofia:{public_location_id:"resyard",public_location_at:stamp}}};
 const before=formatSofiaGiftImpact(memoryArgs(world));
 assert.match(before,/подаренная машина/);
 assert.match(before,/Эту машину тебе подарил Макс/);
 assert.doesNotMatch(formatSofiaGiftImpact(memoryArgs({...world,living_world_finance_player_id:"other"})),/подарил Макс/);
 assert.match(before,/поездка на этой машине пока не подтверждена/);
 assert.equal(buildFinancialRelationshipContext(memoryArgs(world,alina)),"");
 const tick=n=>advanceLivePublicMovement({world,worldId,roster:[sofia],cityMs:t+n*M,realMs:t+n*M,
   lastSimulatedAt:stamp,expandedZones:true,ownedCarsEnabled:true});
 let traffic=false;
 for(let n=0;n<=50;n+=5){
   world=tick(n).world;
   if(projectOwnedCarTraffic({world,worldId,cityMs:t+n*M,realMs:t+n*M}).length)traffic=true;
   if(world.living_world_city_inventory.assetTrips?.length)break;
 }
 assert.equal(traffic,true);
 const ledger=world.living_world_city_inventory;
 assert.equal(ledger.assetTrips.length,1);
 assert.equal(ledger.assetTrips[0].ownerId,"sofia");
 assert.equal(ledger.assetTrips[0].toId,"restaurant");
 assert.equal(ledger.assets[0].parkedAt,"restaurant");
 const after=buildFinancialRelationshipContext(memoryArgs(world,sofia,55));
 assert.match(after,/Последняя подтверждённая поездка/);
 assert.match(after,/Ресторан/);
 assert.doesNotMatch(after,/450000|assetId|gift-city|resparking/);
});

test("a pending or declined offer cannot influence Sofia's personal memory",()=>{
 assert.equal(formatSofiaGiftImpact(memoryArgs(given("pending"))),"");
 assert.equal(formatSofiaGiftImpact(memoryArgs(given("declined"))),"");
 assert.equal(formatSofiaGiftImpact(memoryArgs(given(),max)),"");
});

test("Sofia can choose what to do with an accepted camera without inventing a photo",()=>{
 const funded=apply({},0,"imba",{},-10*M);
 const at=t-9*M, buy=applyCommercePhoneAction({world:funded.world,worldId,characters,cityMs:at,realMs:at,
   confirmedLocationId:"mallshops",request:{revision:1,action:"buy",payload:{storeId:"mallshops",lines:[{sku:"gift_instant_camera",quantity:1}]}}});
 assert.equal(buy.ok,true);
 const itemId=buy.world.living_world_city_inventory.items[0].id;
 const offer=apply(buy.world,2,"item",{kind:"offer_gift",itemId,recipientId:"sofia"},-8*M);
 assert.equal(offer.ok,true);
 assert.equal(formatSofiaGiftImpact(memoryArgs(offer.world)),"");
 const id="a68131a1-65b5-4fcc-a948-6ac7bc136c70";
 const accepted=applyCommercePhoneAction({world:offer.world,worldId,characters,cityMs:t,realMs:t,
   confirmedLocationId:"homehall",liveGift:{type:"story",id,recipientId:"sofia"},
   request:{revision:3,action:"item",payload:{kind:"offer_gift",itemId,recipientId:"sofia",conversationType:"story",conversationId:id}}});
 assert.equal(accepted.ok,true);
 const impact=formatSofiaGiftImpact(memoryArgs(accepted.world));
 assert.match(impact,/взять камеру на прогулку/);
 assert.match(impact,/возможность, а не уже совершённое действие/);
 assert.equal(formatSofiaGiftImpact(memoryArgs(accepted.world,alina)),"");
 assert.equal(formatSofiaGiftImpact(memoryArgs(accepted.world,sofia,31*24*60)),"");
});
