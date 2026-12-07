import test from "node:test";
import assert from "node:assert/strict";
import {financeRoster} from "../src/living-world/finance-player.js";
import {readCommercePhone,applyCommercePhoneAction,parseCommercePhoneAction} from "../src/living-world/commerce-phone.js";
const t=Date.parse("2026-12-07T12:00:00Z"),worldId="w",characters=[{id:"s",name:"София",age:27},{id:"a",name:"Алина",age:26}];
const base={worldId,characters,cityMs:t,realMs:t,confirmedLocationId:"center"};
const act=(world,revision,action,payload,n=0,extra={})=>applyCommercePhoneAction({...base,world,cityMs:t+n,realMs:t+n,request:{action,revision,payload},...extra});
const view=(world,n=0)=>readCommercePhone({...base,world,cityMs:t+n,realMs:t+n});
test("stable player identity works without a Max NPC and cannot be replaced by client",()=>{
 const a=view({}),b=view({});
 assert.ok(a);assert.equal(a.playerId,b.playerId);assert.equal(a.wallet.balance,5000);
 assert.equal(a.contacts.length,2);
 assert.equal(parseCommercePhoneAction({action:"imba",revision:0,payload:{playerId:"s"}}),null);
 assert.equal(parseCommercePhoneAction({action:"buy",revision:0,payload:{storeId:"mall",lines:[{sku:"clothing",quantity:1,unitPrice:1}]}}),null);
 assert.equal(financeRoster([...characters,{id:"p",name:"Макс",age:30},{id:"q",name:"Max",age:30}],worldId),null);
 assert.equal(view({living_world_finance_player_id:"s"}),null);
});
test("phone revision prevents replay and wallet debits match actual inventory",()=>{
 const start={},cap=act(start,0,"imba",{});assert.equal(cap.ok,true);
 assert.equal(view(cap.world).wallet.balance,100005000);
 const req={storeId:"online_market",lines:[{sku:"clothing",quantity:1}]};
 const paid=act(cap.world,1,"buy",req,1);assert.equal(paid.ok,true);
 assert.equal(view(paid.world,1).wallet.balance,100003050);
 assert.equal(view(paid.world,1).inventory.orders.length,1);
 const replay=act(paid.world,1,"buy",req,2);assert.equal(replay.ok,false);assert.equal(replay.reason,"stale_revision");assert.equal(replay.world,paid.world);
 assert.equal(act(paid.world,2,"buy",{storeId:"mallshops",lines:[{sku:"clothing",quantity:1}]},2).ok,false);
 assert.equal(act(paid.world,2,"imba",{},2).ok,false);
});
test("family mandate and transfers are authorized separately; private third-party wallet is not exposed",()=>{
 const cap=act({},0,"imba",{});
 const bank=act(cap.world,1,"family_card",{enabled:true,dailyLimit:2000,monthlyAllowance:1000,expectedBankRevision:0},1);
 assert.equal(bank.ok,true);
 const sent=act(bank.world,2,"transfer",{recipientId:"s",amount:1000},2);assert.equal(sent.ok,true);
 const state=view(sent.world,2);
 assert.equal(state.family.dailyLimit,2000);assert.equal(state.wallet.balance,100004000);
 assert.ok(!Object.hasOwn(state,"accounts"));assert.ok(!Object.hasOwn(state,"world"));
 assert.equal(act(sent.world,3,"transfer",{recipientId:"unknown",amount:100},3).ok,false);
});
test("ride requests and home keys do not grant movement without trusted adapter",()=>{
 const cap=act({},0,"imba",{});
 const taxi=act(cap.world,1,"ride",{kind:"book_taxi",fromId:"center",toId:"cafe",maxFare:230},1);
 assert.equal(taxi.ok,true);assert.equal(view(taxi.world,1).wallet.balance,100005000);
 assert.equal(view(taxi.world,1).rides[0].status,"accepted");
 assert.equal(act(cap.world,1,"ride",{kind:"book_taxi",fromId:"park",toId:"cafe",maxFare:1000},1).ok,false);
 assert.equal(parseCommercePhoneAction({action:"residence",revision:1,payload:{kind:"enter",propertyId:"a".repeat(32)}}),null);
});
