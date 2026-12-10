import test from "node:test";
import assert from "node:assert/strict";
import {applyCommercePhoneAction,readCommercePhone,parseCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {projectLiveGiftReactions,mergeGiftConversationLines} from "../src/living-world/live-gift.js";
import {createCityCommerceRuntime} from "../src/living-world/city-commerce-runtime.js";

const sofia="a68131a1-65b5-4fcc-a948-6ac7bc136c70";
const story="32345678-1234-1234-1234-123456789abc";
const call="72345678-1234-1234-1234-123456789abc";
const ts=Date.parse("2026-12-10T12:00:00Z");
const worldId="live-gift-world";
const people=[{id:sofia,name:"София",age:28}];
const paused={paused:true,revision:7};
const at=(t=ts)=>({worldId,characters:people,cityMs:t,realMs:t,confirmedLocationId:"restaurant"});
const order=(world,request,t)=>applyCommercePhoneAction({...at(t),world,request});
function owned(sku="flowers_order"){
  const paid=order({city_clock:paused},{action:"buy",revision:0,payload:{storeId:"online_market",lines:[{sku,quantity:1}]}},ts);
  assert.equal(paid.ok,true,paid.reason);
  const t=ts+6*3600000,view=readCommercePhone({...at(t),world:paid.world});
  const received=order(paid.world,{action:"item",revision:1,payload:{kind:"receive",orderId:view.inventory.orders[0].id}},t);
  assert.equal(received.ok,true,received.reason);
  const ready=readCommercePhone({...at(t),world:received.world});
  return {world:received.world,item:ready.inventory.items[0].id,balance:ready.wallet.balance,t};
}
function request(item,revision=2,type="story",id=story){
  return {action:"item",revision,payload:{kind:"offer_gift",itemId:item,recipientId:sofia,conversationType:type,conversationId:id}};
}

test("a witnessed live story gift commits ownership, reaction, and no new debit together",async()=>{
  const initial=owned();
  let time=initial.t+1000,verified=false,writes=0,row={world_id:worldId,world_state:initial.world,updated_at:new Date(initial.t).toISOString()};
  const run=createCityCommerceRuntime({
    db:async(table,q,verb,body)=>{if(verb==="PATCH"){assert.equal(q.updated_at,"eq."+row.updated_at);writes++;row={...row,...structuredClone(body)};}return [structuredClone(row)];},
    enabled:()=>true,authorized:who=>who===1,ready:()=>true,resolveWorld:()=>worldId,loadRoster:()=>people,
    readLocation:()=>"restaurant",readClock:()=>time,now:()=>time,isBusy:()=>false,withMutationLease:(_,__,fn)=>fn(),
    resolveLiveGift:()=>verified?{type:"story",id:story,recipientId:sofia}:null,
  });
  const a=request(initial.item);
  assert.deepEqual(await run(1,a),{ok:false,reason:"gift_conversation_changed"});
  assert.equal(writes,0);
  verified=true;
  const accepted=await run(1,a);assert.equal(accepted.ok,true,accepted.reason);assert.match(accepted.giftReaction.text,/букет/);
  const inv=row.world_state.living_world_city_inventory;
  assert.equal(inv.items[0].ownerId,sofia);
  assert.equal(inv.gifts.length,1);assert.equal(inv.gifts[0].status,"accepted");
  assert.deepEqual(row.world_state.city_clock,paused);
  assert.equal((await run(1)).state.wallet.balance,initial.balance);
  assert.deepEqual(projectLiveGiftReactions(row.world_state,worldId,"story",story,sofia),[accepted.giftReaction]);
  assert.deepEqual(projectLiveGiftReactions(row.world_state,worldId,"call",story,sofia),[]);
  assert.deepEqual(projectLiveGiftReactions(row.world_state,worldId,"story",call,sofia),[]);
  assert.deepEqual(projectLiveGiftReactions(row.world_state,worldId,"story",story,"different"),[]);
  assert.equal(mergeGiftConversationLines([{createdAt:new Date(initial.t).toISOString()}],[accepted.giftReaction]).at(-1).id,accepted.giftReaction.id);
  assert.deepEqual(await run(1,a),{ok:false,reason:"stale_revision"});
  assert.equal(writes,1);
});

test("hand over the existing pending gift in an active call, without offering it twice",()=>{
  const {world,item,t}=owned(),a=request(item);
  const pending=order(world,{...a,payload:{kind:"offer_gift",itemId:item,recipientId:sofia}},t+1000);
  assert.equal(pending.ok,true);
  const before=pending.world.living_world_city_inventory.gifts[0];
  assert.equal(before.status,"pending");
  const liveGift={type:"call",id:call,recipientId:sofia};
  const r=applyCommercePhoneAction({...at(t+2000),world:pending.world,request:request(item,3,"call",call),liveGift});
  assert.equal(r.ok,true,r.reason);assert.match(r.giftReaction.text,/Спасибо, Макс/);
  const gifts=r.world.living_world_city_inventory.gifts;
  assert.equal(gifts.length,1);assert.equal(gifts[0].id,before.id);assert.equal(gifts[0].status,"accepted");
  assert.deepEqual(projectLiveGiftReactions(r.world,worldId,"call",call,sofia),[r.giftReaction]);
  assert.equal(parseCommercePhoneAction({...a,payload:{...a.payload,conversationId:"bogus"}}),null);
  assert.equal(parseCommercePhoneAction({...a,payload:{...a.payload,kind:"accept_gift",giftId:before.id}}),null);
});
