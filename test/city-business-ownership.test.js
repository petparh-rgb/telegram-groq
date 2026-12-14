import test from "node:test";
import assert from "node:assert/strict";
import {getCityLocation} from "../src/city-navigation.js";
import {applyCommercePhoneAction,readCommercePhone,parseCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {cityBusinessListing} from "../src/living-world/business-market-catalog.js";
import {businessDay,businessSettlementDue} from "../src/living-world/city-business-ownership.js";
import {advancePlayerBusinessIncome} from "../src/living-world/city-economy.js";
import {getCityRoutine} from "../src/city-routines.js";
import {readEconomyAccounts} from "../src/living-world/city-economy.js";
import {readResidentBusinesses} from "../src/living-world/city-business-ownership.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {careerPhoneOffer,prepareSofiaCareerDream,purchaseCareerListing,finalizeSofiaCareer} from "../src/living-world/sofia-career.js";
const friday=Date.parse("2026-12-11T12:00Z");
const sunday=Date.parse("2026-12-13T00:00Z");
const worldId="business-tests";
const characters=[{id:"max",name:"Макс",age:32},{id:citySofiaId,name:"София",age:30}];
const input={worldId,characters,cityMs:friday,realMs:friday,confirmedLocationId:"homehall"};
const read=(world,cityMs=friday,realMs=friday+5000)=>readCommercePhone({...input,world,cityMs,realMs});
const call=(world,action,payload,realMs,revision=world.living_world_phone_revision??0)=>applyCommercePhoneAction({...input,realMs,world,request:{action,payload,revision}});
const buy=(world,listingId,realMs=friday+1,price=cityBusinessListing(listingId)?.price??1)=>call(world,"buy_business",{listingId,price},realMs);
const start=()=>call({},"imba",{},friday).world;
const advance=(world,cityMs,realMs=friday+4000)=>advancePlayerBusinessIncome({world,worldId,playerId:"max",characters,cityMs,realMs});
test("phone market maps independent commercial entities; public institutions and individual club rooms aren't sold",()=>{
 const view=read({});
 assert.equal(view.businesses.length,15);
 assert.ok(view.businesses.every(b=>b.id==="florist"?b.locationId===null&&b.available:
   b.id==="business-center"?getCityLocation(b.locationId)&&b.owned&&!b.available:getCityLocation(b.locationId)&&b.available));
 assert.ok(view.businesses.find(b=>b.id==="business-center").owned);
 assert.ok(view.businesses.some(b=>b.id==="bar"&&b.locationId==="restbar"));
 for(const id of ["clubvip","home","cityhall","school","sofia-foundation"])
  assert.equal(buy(start(),id).reason,"business_unavailable");
 assert.equal(parseCommercePhoneAction({action:"buy_business",revision:0,payload:{listingId:"cafe",price:1,ownerId:"other"}}),null);
});
test("confirmed purchase debits exactly once, with a stale quote and ownership check",()=>{
 const base=start();
 assert.equal(buy({}, "cafe").reason,"insufficient_funds");
 assert.equal(buy(base,"cafe",friday+1,1).reason,"price_or_availability_changed");
 const paid=buy(base,"cafe");
 assert.ok(paid.ok);
 assert.equal(read(base).wallet.balance-read(paid.world).wallet.balance,4_500_000);
 assert.equal(read(paid.world).businesses.find(b=>b.id==="cafe").owned.gross,0);
 assert.equal(read(paid.world).wallet.journal.at(-1).recipientId,"max");
 assert.equal(call(paid.world,"buy_business",{listingId:"cafe",price:4_500_000},friday+2,1).reason,"stale_revision");
 assert.equal(buy(paid.world,"cafe",friday+2).reason,"business_owned");
});
test("cafe, bar and club settle as net bank income only on completed game days, with pause and catch-up",()=>{
 let w=start();
 for(const [i,id] of ["cafe","bar","nightclub"].entries()){
  const paid=buy(w,id,friday+i+1);assert.ok(paid.ok);w=paid.world;
 }
 const paused={...w,city_clock:{paused:true}};
 assert.equal(advance(paused,sunday),paused);
 assert.equal(advance(w,sunday-1),w);
 assert.equal(businessSettlementDue({world:w,worldId,cityMs:sunday}),true);
 const paid=advance(w,sunday);
 const v=read(paid,sunday),sum=v.businesses.reduce((n,b)=>n+(b.owned?.lastProfit??0),0);
 assert.equal(v.businesses.find(b=>b.id==="cafe").owned.lastProfit,14510);
 assert.ok(sum>0);
 assert.equal(v.wallet.balance-read(w).wallet.balance,sum);
 assert.equal(v.wallet.journal.at(-1).kind,"business_income");
 assert.equal(v.wallet.journal.at(-1).amount,sum);
 assert.equal(advance(paid,sunday),paid);
 const catchup=advance(paid,sunday+14*businessDay,friday+5000);
 const owner=read(catchup,sunday+14*businessDay).businesses.find(b=>b.id==="cafe").owned;
 assert.equal(owner.gross-owner.costs,owner.paid);
 assert.equal(owner.paid,14510+10*10000+4*14510);
});
test("an agency already owned by Max can be gifted through Sofia's scene without another debit",()=>{
 const storyId="64a0c240-2860-48f4-96df-4fac04683832";
 const base=buy(start(),"model-agency").world;
 const scope={worldId,storyId};
 const dream=prepareSofiaCareerDream({...scope,world:base,turnId:"120",spoken:"О чём ты мечтаешь?"});
 assert.equal(careerPhoneOffer({...scope,world:dream.world}),null);
 const proposal=prepareSofiaCareerDream({...scope,world:dream.world,turnId:"121",spoken:"Хочешь, я подарю тебе агентство?"});
 const offer=careerPhoneOffer({...scope,world:proposal.world});
 assert.ok(offer.ownedGift);assert.equal(offer.price,0);
 const gift=purchaseCareerListing({...scope,world:proposal.world,turnId:"121",listingId:"model-agency",roster:characters,cityMs:friday,realMs:friday+2});
 assert.ok(gift.ok);
 assert.equal(gift.world.living_world_city_economy,base.living_world_city_economy);
 const done=finalizeSofiaCareer({...scope,world:gift.world,cityMs:friday+1000,realMs:friday+3000});
 assert.equal(done.city_sofia_career.agency.ownerId,citySofiaId);
 assert.ok(read(done,friday+1000).businesses.find(b=>b.id==="model-agency").owned.transferred);
 const after=advance(done,sunday);
 assert.equal(read(after,sunday).wallet.balance,read(done).wallet.balance);
 assert.equal(readEconomyAccounts(after.living_world_city_economy,worldId,friday+5000).find(a=>a.actorId===citySofiaId).journal[0].kind,"business_income");
 assert.equal(buy(done,"model-agency",friday+4000).ok,false);
});
test("a manager keeps ownership, changes the resident schedule, and may be removed",()=>{
 const base=buy(start(),"cafe").world;
 const assign={listingId:"cafe",kind:"assign",recipientId:citySofiaId};
 const no=(payload)=>call(base,"business_role",payload,friday+2);
 assert.equal(no({...assign,recipientId:"bad"}).reason,"participant_unavailable");
 assert.equal(no({...assign,recipientId:"max"}).reason,"participant_unavailable");
 assert.equal(no({...assign,listingId:"nightclub"}).reason,"business_unavailable");
 assert.equal(no({...assign,profitRecipient:citySofiaId}).reason,"invalid_request");
 const result=no(assign);
 assert.ok(result.ok);
 const appointed=result.world;
 assert.strictEqual(appointed.living_world_city_economy,base.living_world_city_economy);
 assert.equal(read(appointed).businesses.find(b=>b.id==="cafe").owned.managerId,citySofiaId);
 assert.equal(appointed.city_text_inbox.rows.at(-1).recipient,citySofiaId);
 const worker={id:citySofiaId,age:30,name:"Новый житель",cityBusinesses:readResidentBusinesses(appointed.city_owned_businesses,worldId,citySofiaId)};
 assert.equal(getCityRoutine(worker,new Date("2026-12-12T10:00Z")).locationId,"cafe");
 assert.equal(getCityRoutine(worker,new Date("2026-12-12T10:00Z")).businessRole,"manager");
 const after=advance(appointed,sunday);
 assert.equal(read(after,sunday).wallet.balance-read(appointed).wallet.balance,14510);
 assert.ok(!readEconomyAccounts(after.living_world_city_economy,worldId,friday+5000).some(a=>a.actorId===citySofiaId));
 const removed=call(appointed,"business_role",{listingId:"cafe",kind:"remove"},friday+3);
 assert.ok(removed.ok);
 assert.deepEqual(readResidentBusinesses(removed.world.city_owned_businesses,worldId,citySofiaId),[]);
});
test("gift reserves closed days for Max and routes future profit to the resident wallet without double credit",()=>{
 const base=buy(start(),"cafe").world;
 const gift={listingId:"cafe",kind:"gift",recipientId:citySofiaId};
 const gifted=applyCommercePhoneAction({...input,world:base,cityMs:sunday,realMs:friday+2,
  request:{action:"business_role",payload:gift,revision:base.living_world_phone_revision}});
 assert.ok(gifted.ok);
 assert.strictEqual(gifted.world.living_world_city_economy,base.living_world_city_economy);
 const reserve=gifted.world.city_owned_businesses.entries.cafe.maxReserve;
 assert.equal(reserve,14510);
 assert.equal(call(gifted.world,"business_role",gift,friday+3,base.living_world_phone_revision).reason,"stale_revision");
 assert.equal(call(gifted.world,"business_role",gift,friday+3).reason,"business_unavailable");
 const monday=sunday+businessDay, paid=advance(gifted.world,monday);
 const a=readEconomyAccounts(paid.living_world_city_economy,worldId,friday+5000);
 assert.equal(a.find(x=>x.actorId==="max").journal.at(-1).amount,reserve);
 assert.equal(a.find(x=>x.actorId===citySofiaId).journal.at(-1).amount,14510);
 const snapshot=read(paid,monday).businesses.find(b=>b.id==="cafe").owned;
 assert.equal(snapshot.recipientId,citySofiaId);
 assert.equal(snapshot.paid,reserve); // Max sees only his pre-gift accounting.
 assert.equal(snapshot.balance,0);
 assert.equal(advance(paid,monday),paid);
});
test("giving the model agency by phone updates Sofia's career and does not unlock a second purchase",()=>{
 const base=buy(start(),"model-agency").world;
 const result=call(base,"business_role",{listingId:"model-agency",kind:"gift",recipientId:citySofiaId},friday+2);
 assert.ok(result.ok);assert.equal(result.world.city_sofia_career.agency.ownerId,citySofiaId);
 assert.strictEqual(result.world.living_world_city_economy,base.living_world_city_economy);
 assert.equal(buy(result.world,"model-agency",friday+3).reason,"business_owned");
});
