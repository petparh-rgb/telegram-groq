import test from "node:test";
import assert from "node:assert/strict";
import {createCityCommerceRuntime} from "../src/living-world/city-commerce-runtime.js";
import {advanceCityEconomyWorld,economyPlanningContext} from "../src/living-world/economy-world-step.js";
import {readCommercePhone,applyCommercePhoneAction} from "../src/living-world/commerce-phone.js";

const ts=Date.parse("2026-12-08T10:00:00Z");
const worldId="world-demo";
const roster=[{id:"s",name:"София",age:26},{id:"ir",name:"Ирина",age:31}];
const sku="book",storeId="online_market";
const order={revision:0,action:"buy",payload:{storeId,lines:[{sku,quantity:1}]}};
const scope={worldId,characters:roster,realMs:ts,cityMs:ts,confirmedLocationId:"bank"};

test("wallet reads are lock-free; replay, mismatched actor and competing versions cannot charge twice",async()=>{
 let leases=0,updates=0,busy=false,on=true,acceptCAS=true;
 let row={world_id:worldId,world_state:{other:"retained"},updated_at:new Date(ts-10).toISOString()};
 const runner=createCityCommerceRuntime({
  db:async (table,params,verb,body)=>{
   assert.equal(table,"bot_world_states");
   assert.equal(params.world_id,"eq."+worldId);
   if(verb!=="PATCH")return [structuredClone(row)];
   updates++;
   assert.equal(params.updated_at,"eq."+row.updated_at);
   if(!acceptCAS)return [];
   row={...row,...structuredClone(body)};return [structuredClone(row)];
  },
  enabled:()=>on,authorized:id=>id===123,ready:()=>true,resolveWorld:()=>worldId,
  loadRoster:()=>roster,readLocation:()=>"bank",readClock:()=>ts,now:()=>ts,
  isBusy:()=>busy,withMutationLease:async (id,w,fn)=>{assert.equal(id,123);assert.equal(w,worldId);leases++;return fn();},
 });
 const first=await runner(123);
 assert.equal(leases,0);
 assert.equal((await runner(456,order)),null);
 assert.equal(first.state.wallet.balance,5000);
 busy=true;assert.deepEqual(await runner(123,order),{ok:false,reason:"world_busy"});
 busy=false;acceptCAS=false;assert.deepEqual(await runner(123,order),{ok:false,reason:"write_not_confirmed"});
 assert.equal((await runner(123)).state.wallet.balance,5000);
 acceptCAS=true;assert.deepEqual(await runner(123,order),{ok:true,revision:1});
 assert.deepEqual(await runner(123,order),{ok:false,reason:"stale_revision"});
 const final=(await runner(123)).state;
 assert.equal(final.wallet.balance,4350);
 assert.equal(final.inventory.orders.length,1);
 assert.equal(row.world_state.other,"retained");
 assert.equal(updates,2);
 on=false;assert.equal(await runner(123),null);
});

test("only a witnessed NPC request enters the wishlist, and a user confirmation funds it once",()=>{
 const runKey="worldlife:"+worldId+":test";
 const saved={world_id:worldId,event_type:"offscreen",event_key:runKey+":event:one",
   description:"София отправила просьбу о книге.",participant_ids:["s"],known_by:["s"],occurred_at:new Date(ts-1000).toISOString()};
 const proposals={family_purchase_requests:[{actor_id:"s",store_id:storeId,lines:[{sku,quantity:1}],event_description:saved.description}]};
 const input={enabled:true,world:{},...scope,occupiedIds:[],realStart:ts-60_000,proposals,runKey,eventCityAt:at=>at};
 const unproven=advanceCityEconomyWorld({...input,savedRows:[]});
 assert.equal(readCommercePhone({...scope,world:unproven}).requests.length,0);
 const world=advanceCityEconomyWorld({...input,savedRows:[saved]});
 const state=readCommercePhone({...scope,world});
 assert.equal(state.requests.length,1);
 assert.equal(state.wallet.balance,5000);
 const confirmed=applyCommercePhoneAction({...scope,world,realMs:ts+100,cityMs:ts+100,request:{
   action:"pay_request",revision:state.revision,payload:{requestId:state.requests[0].id,decision:"pay"},
 }});
 assert.equal(confirmed.ok,true);
 const after=readCommercePhone({...scope,world:confirmed.world,realMs:ts+100,cityMs:ts+100});
 assert.equal(after.wallet.balance,4350);
 assert.equal(after.requests[0].display_status,"paid");
 assert.equal(after.inventory.orders.length,0,"purchased item goes to Sofia, not Max");
 assert.equal(advanceCityEconomyWorld({...input,enabled:false,world:confirmed.world}).living_world_phone_revision,1);
 assert.ok(economyPlanningContext({...scope,world:confirmed.world,realMs:ts+100,cityMs:ts+100,occupiedIds:[]}).join("").includes("поступ"));
});

test("new adult venue cannot sell admission when closed or without an adult actor", async()=>{
 const {catalogPurchaseAllowed}=await import("../src/living-world/city-catalog.js");
 assert.equal(catalogPurchaseAllowed("show_entry","stripclub",Date.parse("2026-12-08T23:00:00Z"),{adult:false}),false);
 assert.equal(catalogPurchaseAllowed("show_entry","stripclub",ts,{adult:true}),false);
 assert.equal(catalogPurchaseAllowed("show_entry","stripclub",Date.parse("2026-12-08T23:00:00Z"),{adult:true}),true);
});

test("ready paid orders can be collected once without another charge or changing city focus",()=>{
 const initial={city_clock:{paused:true,revision:7},unrelated:"keep"};
 const paid=applyCommercePhoneAction({...scope,world:initial,request:order});
 assert.equal(paid.ok,true);
 const base=readCommercePhone({...scope,world:paid.world});
 const pending=base.inventory.orders[0];
 const receive={action:"item",revision:base.revision,payload:{kind:"receive",orderId:pending.id}};
 assert.equal(applyCommercePhoneAction({...scope,world:paid.world,request:receive}).reason,"order_not_ready");
 const ready={...scope,cityMs:pending.readyAt,realMs:ts+1000};
 const received=applyCommercePhoneAction({...ready,world:paid.world,request:receive});
 assert.equal(received.ok,true);
 const later=readCommercePhone({...ready,world:received.world});
 assert.equal(later.wallet.balance,base.wallet.balance);
 assert.equal(later.inventory.items[0].sku,sku);
 assert.equal(later.inventory.orders[0].delivery_status,"received");
 assert.deepEqual(received.world.city_clock,initial.city_clock);
 assert.equal(received.world.unrelated,"keep");
 assert.equal(applyCommercePhoneAction({...ready,world:received.world,request:{...receive,revision:later.revision}}).reason,"order_not_ready");
});
