import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {readCityText,sendCityText} from "../src/city-text-inbox.js";
import {resolveCityTextAction} from "../src/city-text-actions.js";
import {applyCommercePhoneAction,readCommercePhone,parseCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {readEconomyAccounts,advanceResidentWallets} from "../src/living-world/city-economy.js";
import {advanceLiveMoney,readCityMoneyRequests} from "../src/living-world/city-chat-money.js";
import {readOwnerCommerce} from "../src/living-world/city-inventory.js";
const artem="0129819b-5b1b-4509-bca6-8b4fc08f99ca",worldId="city-money-test";
const roster=[{id:citySofiaId,name:"София",age:28},{id:artem,name:"Артём",age:30}];
const cityMs=Date.parse("2026-12-09T12:00Z");
const base={worldId,characters:roster,roster,cityMs,realMs:cityMs,financeEnabled:true,confirmedLocationId:"park"};
const read=world=>readCommercePhone({...base,world,realMs:cityMs+100});
const op=(world,action,payload,realMs=cityMs+10)=>applyCommercePhoneAction({...base,world,realMs,request:{action,payload,revision:world.living_world_phone_revision??0}});
const own=(world,id)=>readOwnerCommerce({previous:world.living_world_city_inventory,worldId,actorId:id,cityMs,realMs:cityMs+100});
test("instant shop charges exactly once, creates ownership and writes a private reaction in the same commit",()=>{
 const payload={recipientId:citySofiaId,sku:"flowers_order",amount:1250};
 const gift=op({},"chat_gift",payload);
 assert.equal(gift.ok,true);
 assert.equal(read(gift.world).wallet.balance,3750);
 assert.equal(own(gift.world,citySofiaId).items.find(x=>x.sku==="flowers_order").ownerId,citySofiaId);
 assert.equal(own(gift.world,citySofiaId).orders.length,0);
 assert.equal(own(gift.world,read(gift.world).playerId).items.length,0);
 const thread=readCityText({...base,world:gift.world}).threads[0];
 assert.equal(thread.id,citySofiaId);
 assert.match(thread.messages[0].text,/Подарок: Авторский букет.*Получен/u);
 assert.match(thread.messages[1].text,/спасибо/iu);
 assert.equal(readCityText({...base,world:gift.world,viewerId:artem}).threads.length,0);
 assert.equal(op({},"chat_gift",{...payload,amount:1}).reason,"price_or_availability_changed");
 assert.equal(op({},"chat_gift",{...payload,recipientId:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}).reason,"participant_unavailable");
 assert.equal(parseCommercePhoneAction({action:"chat_gift",payload:{...payload,sku:"underwear"},revision:0}),null);
 assert.equal(applyCommercePhoneAction({...base,world:gift.world,realMs:cityMs+11,
  request:{action:"chat_gift",payload,revision:0}}).reason,"stale_revision");
});
test("request in Sofia's text thread transfers her requested amount, refuses substitution, and marks the request paid once",()=>{
 const payload={recipient:citySofiaId,message:"Тебе нужны деньги?",nonce:"b7a6457b-17e5-4e8f-aad5-49f836669572"};
 const initial={...base,world:{}};
 const sent=sendCityText({...initial,payload,resolveReply:p=>resolveCityTextAction({...initial,payload:p})});
 const [req]=readCityMoneyRequests({...base,world:sent.world});
 assert.equal(req.kind,"cash");
 assert.equal(req.status,"pending");
 assert.match(readCityText({...base,world:sent.world}).threads[0].messages.at(-1).text,/Макс/);
 assert.equal(op(sent.world,"chat_transfer",{amount:req.amount,recipientId:artem,requestId:req.id}).reason,"request_unavailable");
 assert.equal(op(sent.world,"chat_transfer",{amount:req.amount+1,recipientId:citySofiaId,requestId:req.id}).reason,"price_or_availability_changed");
 const done=op(sent.world,"chat_transfer",{amount:req.amount,recipientId:citySofiaId,requestId:req.id});
 assert.equal(done.ok,true);
 const wallets=readEconomyAccounts(done.world.living_world_city_economy,worldId,cityMs+100);
 assert.equal(wallets.find(x=>x.actorId===citySofiaId).balance,5000+req.amount);
 assert.equal(read(done.world).wallet.balance,5000-req.amount);
 assert.equal(readCityMoneyRequests({...base,world:done.world})[0].status,"paid");
 assert.equal(op(done.world,"chat_transfer",{amount:req.amount,recipientId:citySofiaId,requestId:req.id},cityMs+20).reason,"request_unavailable");
 const declined=op(sent.world,"chat_decline",{recipientId:citySofiaId,requestId:req.id});
 assert.equal(declined.ok,true);
 assert.equal(read(declined.world).wallet.balance,5000);
 assert.equal(readCityMoneyRequests({...base,world:declined.world})[0].status,"declined");
});
const event=(actorId,locationId,revision=1)=>({actorId,locationId,revision,type:"arrive",worldId,cityMs,recordedAt:new Date(cityMs).toISOString()});
test("resident wallets spend and earn independently from confirmed arrivals, not forecasts or model claims",()=>{
 const locs={[citySofiaId]:"mallshops",[artem]:"office"};
 const world={per_character:Object.fromEntries(Object.entries(locs).map(([id,loc])=>[id,{public_location_id:loc,public_location_at:new Date(cityMs).toISOString()}])),
  living_world_execution:{revision:2,journal:[event(citySofiaId,"mallshops"),event(artem,"office",2)]}};
 const sim=(w,realMs=cityMs)=>advanceLiveMoney({...base,world:w,realMs,advanceWallets:advanceResidentWallets});
 const forecast=sim({...world,living_world_execution:undefined});
 assert.ok(forecast.living_world_city_economy.accounts.every(a=>a.balance===5000));
 const out=sim(world),wallets=out.living_world_city_economy.accounts;
 assert.ok(wallets.find(a=>a.actorId===citySofiaId).spent>0);
 assert.equal(wallets.find(a=>a.actorId===artem).earned,1500);
 assert.match(readCityText({...base,world:out}).threads[0].messages[0].text,/подаришь/iu);
 assert.equal(sim(out,cityMs+1),out);
 const bogus=sim({...world,per_character:{...world.per_character,[citySofiaId]:{...world.per_character[citySofiaId],private_zone_id:"x"}}});
 assert.equal(bogus.living_world_city_economy.accounts.find(a=>a.actorId===citySofiaId).spent,0);
});

test("a paid request, its bank receipt and a delivered gift survive repeated time skips and reload",async()=>{
 const {createCityClock,skipCityClock}=await import("../src/city-clock.js");
 const {advanceSkippedCityMovement}=await import("../src/living-world/clock-movement-replay.js");
 const payload={recipient:citySofiaId,message:"Тебе нужны деньги?",nonce:"b7a6457b-17e5-4e8f-aad5-49f836669572"};
 const initial={...base,world:{}};
 const sent=sendCityText({...initial,payload,resolveReply:p=>resolveCityTextAction({...initial,payload:p})});
 const [req]=readCityMoneyRequests({...base,world:sent.world});
 const done=op(sent.world,"chat_transfer",{amount:req.amount,recipientId:citySofiaId,requestId:req.id});
 assert.ok(done.ok,done.reason);
 const gift=op(done.world,"chat_gift",{recipientId:citySofiaId,sku:"flowers_order",amount:1250},cityMs+20);
 assert.ok(gift.ok,gift.reason);
 const acceptedAt=cityMs+100;
 let world={...gift.world,city_clock:createCityClock(acceptedAt)};
 for(let i=0;i<2;i++){
  const realMs=acceptedAt+i*1000;
  const jump={...world,city_clock:skipCityClock(world.city_clock,realMs,12,i)};
  const result=advanceSkippedCityMovement({world:jump,worldId,roster,realMs,lastSimulatedAt:new Date(acceptedAt).toISOString(),expandedZones:true});
  assert.equal(result.steps,144);
  world=JSON.parse(JSON.stringify(result.world));
 }
 const after={...base,world,cityMs:world.city_clock.cityAnchorMs,realMs:acceptedAt+3000};
 assert.deepEqual(world.living_world_city_economy,gift.world.living_world_city_economy);
 assert.deepEqual(world.living_world_city_inventory,gift.world.living_world_city_inventory);
 assert.equal(readCityMoneyRequests(after)[0].status,"paid");
 assert.equal(readCommercePhone(after).wallet.balance,5000-req.amount-1250);
 const thread=readCityText(after).threads.find(t=>t.id===citySofiaId);
 assert.equal(thread.messages.filter(m=>m.text.startsWith("Перевод:")).length,1);
 assert.equal(thread.messages.filter(m=>m.text.startsWith("Подарок:")).length,1);
 const duplicate=applyCommercePhoneAction({...after,request:{action:"chat_transfer",revision:world.living_world_phone_revision,
  payload:{recipientId:citySofiaId,requestId:req.id,amount:req.amount}}});
 assert.equal(duplicate.ok,false);
 assert.equal(duplicate.reason,"request_unavailable");
});
