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

test("only recent offscreen gifts received by Sofia generate one stable thank-you call ID each",async()=>{
  const {selectGiftThanksCalls,giftThanksOpening}=await import("../src/living-world/gift-thanks-call.js");
  const {applyCommerceAction}=await import("../src/living-world/city-inventory.js");
  const {financeRoster}=await import("../src/living-world/finance-player.js");
  const {world,item,t}=owned();
  const prior=order(world,{action:"item",revision:2,payload:{kind:"offer_gift",itemId:item,recipientId:sofia}},t+1000);
  assert.equal(prior.ok,true);
  const scope=financeRoster(people,worldId,world.living_world_finance_player_id);
  const gift=prior.world.living_world_city_inventory.gifts[0];
  const accepted=applyCommerceAction({...at(t+2000),characters:scope.characters,actorId:sofia,
    previous:prior.world.living_world_city_inventory,action:{kind:"accept_gift",gift_id:gift.id},
    operationSource:"worldlife:"+worldId+":test:event:accept-bouquet"});
  assert.equal(accepted.ok,true,accepted.reason);
  const running={...prior.world,city_clock:{revision:1,rate:4,cityAnchorMs:t+3000,realAnchorMs:t+3000},city_clock_processed_revision:1,living_world_city_inventory:accepted.state};
  const [intent]=selectGiftThanksCalls(running,worldId,t+3000,t+3000);
  assert.match(intent.id,/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.equal(selectGiftThanksCalls(running,worldId,t+4000,t+4000)[0].id,intent.id);
  assert.match(giftThanksOpening(intent.context,sofia),/букетом/);
  assert.equal(giftThanksOpening(intent.context,"other"),null);
  assert.deepEqual(selectGiftThanksCalls({...running,city_clock:{...running.city_clock,paused:true}},worldId,t+3000,t+3000),[]);
  assert.deepEqual(selectGiftThanksCalls({...running,city_clock_processed_revision:0},worldId,t+3000,t+3000),[]);
  assert.deepEqual(selectGiftThanksCalls(running,worldId,t+3*3600000,t+3*3600000),[]);
  const live=applyCommercePhoneAction({...at(t+3000),world:prior.world,request:request(item,3),liveGift:{type:"story",recipientId:sofia,id:story}});
  assert.equal(live.ok,true);
  assert.deepEqual(selectGiftThanksCalls({...running,living_world_city_inventory:live.world.living_world_city_inventory},worldId,t+4000,t+4000),[]);
});
