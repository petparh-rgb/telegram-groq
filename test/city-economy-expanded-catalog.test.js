import test from "node:test";
import assert from "node:assert/strict";
import {getCityLocation} from "../src/city-navigation.js";
import {applyCommercePhoneAction,readCommercePhone} from "../src/living-world/commerce-phone.js";
import {applyCommerceAction,readOwnerCommerce} from "../src/living-world/city-inventory.js";
import {CITY_CATALOG,ONLINE_STORES} from "../src/living-world/city-catalog.js";

const start=Date.parse("2026-12-07T12:00:00Z");
const base={worldId:"city-test",characters:[{id:"s",name:"София",age:27}]};
function read(world,location,ms=start){
 return readCommercePhone({...base,world,cityMs:ms,realMs:ms,confirmedLocationId:location});
}
function buy(world,revision,location,storeId,lines,ms=start){
 return applyCommercePhoneAction({...base,world,cityMs:ms,realMs:ms,confirmedLocationId:location,request:{action:"buy",revision,payload:{storeId,lines}}});
}
const line=(sku,quantity=1)=>({sku,quantity});
test("new catalog uses real City venues without changing existing receipt prices",()=>{
 for(const sku of ["espresso","brunch","pasta","dinner_for_two","cafe_table","restaurant_table","cinema_for_two","bike_rental","photo_session","flowers_order","chocolate_box","fruit_basket","notebook","bracelet","board_game","scented_candle","weekend_bag"]){
  const item=CITY_CATALOG[sku];
  assert.ok(item.locations.every(id=>ONLINE_STORES.includes(id)||getCityLocation(id)),sku);
 }
 assert.equal(CITY_CATALOG.coffee.price,200);
 assert.equal(CITY_CATALOG.clothing.price,1800);
});
test("restaurant meal and table use verified location, debit together, and create receipt only",()=>{
 const lines=[line("dinner_for_two"),line("restaurant_table")];
 const initial={};
 assert.equal(buy(initial,0,"cafe","restaurant",lines).reason,"venue_unavailable");
 assert.equal(read(initial,"restaurant").wallet.balance,5000);
 const paid=buy(initial,0,"resthall","resthall",lines);
 assert.equal(paid.ok,true);
 const view=read(paid.world,"resthall");
 assert.equal(view.wallet.balance,2650);
 assert.equal(view.wallet.journal[0].amount,2350);
 assert.deepEqual(view.inventory.items,[]);
 assert.deepEqual(view.inventory.orders,[]);
 assert.equal(buy(paid.world,0,"resthall","resthall",lines,start+1).reason,"stale_revision");
 assert.equal(buy(paid.world,1,"resthall","resthall",[line("dinner_for_two",2)],start+1).reason,"insufficient_funds");
});
test("local and delivered goods use the same receipt-backed inventory",()=>{
 const local=buy({},0,"cafe","cafe",[line("chocolate_box"),line("espresso")]);
 assert.equal(local.ok,true);
 const view=read(local.world,"cafe");
 assert.equal(view.wallet.balance,4360);
 assert.equal(view.inventory.items[0].sku,"chocolate_box");
 assert.deepEqual(view.inventory.orders,[]);
 const online=buy(local.world,1,"cafe","online_market",[line("flowers_order")],start+1);
 assert.equal(online.ok,true);
 const readyTime=start+1+6*3600000;
 const pre=read(online.world,"cafe",readyTime);
 assert.equal(pre.wallet.balance,2960);
 const [order]=pre.inventory.orders;
 assert.equal(order.delivery_status,"ready");
 const received=applyCommercePhoneAction({...base,world:online.world,cityMs:readyTime,realMs:readyTime,confirmedLocationId:"cafe",request:{action:"item",revision:2,payload:{kind:"receive",orderId:order.id}}});
 assert.equal(received.ok,true);
 assert.equal(read(received.world,"cafe",readyTime).inventory.items[1].sku,"flowers_order");
});
test("catalog shows trusted location and current hours without enabling remote local spending",()=>{
 const view=read({},"cafe");
 assert.deepEqual(view.catalog.find(row=>row.id==="espresso").availableAt,["cafe"]);
 assert.deepEqual(view.catalog.find(row=>row.id==="dinner_for_two").availableAt,[]);
 assert.deepEqual(view.catalog.find(row=>row.id==="flowers_order").availableAt,["online_market"]);
 assert.deepEqual(read({},"nightclub").catalog.find(row=>row.id==="club_entry").availableAt,[]);
});

test("a new shop gift becomes a receipt-backed possession of any registered recipient who accepts it",()=>{
 const paid=buy({},0,"mallshops","mallshops",[line("gift_photo_album")]);
 assert.equal(paid.ok,true);
 const view=read(paid.world,"mallshops");
 assert.equal(view.wallet.balance,4120);
 const [item]=view.inventory.items;
 assert.equal(item.sku,"gift_photo_album");
 const args={worldId:base.worldId,characters:[...base.characters,{id:"a",name:"Артём",age:28},{id:view.playerId,name:"Макс",age:31}],cityMs:start+1,realMs:start+1};
 const offered=applyCommerceAction({...args,actorId:view.playerId,previous:paid.world.living_world_city_inventory,action:{kind:"offer_gift",item_id:item.id,recipient_id:"a"}});
 assert.equal(offered.ok,true);
 assert.equal(readOwnerCommerce({...args,actorId:"a",previous:offered.state}).items.length,0);
 const accepted=applyCommerceAction({...args,realMs:start+2,actorId:"a",previous:offered.state,action:{kind:"accept_gift",gift_id:offered.state.gifts[0].id}});
 assert.equal(accepted.ok,true);
 assert.equal(readOwnerCommerce({...args,realMs:start+2,actorId:"a",previous:accepted.state}).items[0].sku,"gift_photo_album");
});
