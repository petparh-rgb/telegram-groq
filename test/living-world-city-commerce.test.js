import test from "node:test";
import assert from "node:assert/strict";
import {CITY_CATALOG,readStoreCatalog,catalogPurchaseAllowed} from "../src/living-world/city-catalog.js";
import {advanceEconomy,applyPlayerPurchase,applyPlayerTransfer,readPlayerWallet} from "../src/living-world/city-economy.js";
const H=3600000,t=Date.parse("2026-12-07T12:00:00Z");
const worldId="w",characters=[{id:"a",name:"Алина",age:26},{id:"s",name:"София",age:27},{id:"p",name:"Макс",age:30},{id:"m",name:"Другой",age:17}];
const base={worldId,characters,cityMs:t,realMs:t,playerId:"p",sequence:1};
test("city catalog covers physical venues and distinct online stores; club hours and adult shop are enforced",()=>{
 assert.ok(Object.keys(CITY_CATALOG).length>=30);
 for(const id of ["cafe","restaurant","mallshops","mallfood","mallcinema","gym","reception","clubbar","centerstop","park","waterfront","online_market","online_intimate"])assert.ok(readStoreCatalog(id,{adult:true}).length,id);
 assert.equal(readStoreCatalog("online_intimate").some(x=>x.id==="condoms"),false);
 assert.equal(catalogPurchaseAllowed("condoms","online_intimate",t,{adult:false}),false);
 assert.equal(catalogPurchaseAllowed("club_entry","nightclub",t,{adult:true}),false);
 assert.equal(catalogPurchaseAllowed("club_entry","nightclub",t+11*H,{adult:true}),true);
});
test("player physical and online checkout is explicit, location scoped and replay protected",()=>{
 const a={...base,sku:"coffee",storeId:"cafe",confirmedLocationId:"cafe"};
 assert.equal(applyPlayerPurchase({...a,confirmedLocationId:"mall"}).ok,false);
 assert.equal(applyPlayerPurchase({...a,playerId:"s"}).ok,false);
 const first=applyPlayerPurchase(a);
 assert.equal(first.ok,true);assert.equal(first.receipt.balanceAfter,4800);
 assert.equal(applyPlayerPurchase({...a,previous:first.state,realMs:t+1}).ok,false);
 const online=applyPlayerPurchase({...base,previous:first.state,sequence:2,realMs:t+1,sku:"personal_lubricant",storeId:"online_intimate"});
 assert.equal(online.ok,true);assert.equal(readPlayerWallet({...base,previous:online.state,realMs:t+1}).balance,4300);
 assert.equal(applyPlayerPurchase({...base,previous:online.state,sequence:3,realMs:t+2,sku:"electronics",storeId:"online_market"}).ok,true);
});
test("transfer is atomic, cannot overdraw or replay, and is reflected in both wallets",()=>{
 const first=applyPlayerTransfer({...base,recipientId:"s",amount:1000});
 assert.equal(first.ok,true);
 assert.equal(first.state.accounts.find(x=>x.actorId==="p").balance,4000);
 assert.equal(first.state.accounts.find(x=>x.actorId==="s").balance,6000);
 assert.equal(applyPlayerTransfer({...base,previous:first.state,realMs:t+1,recipientId:"s",amount:1000}).ok,false);
 assert.equal(applyPlayerTransfer({...base,previous:first.state,sequence:2,realMs:t+1,recipientId:"s",amount:5000}).ok,false);
 assert.equal(applyPlayerTransfer({...base,recipientId:"m",amount:100}).ok,false);
 const s=advanceEconomy({...base,previous:first.state,realStart:t,realMs:t+1});
 assert.equal(s.accounts.find(x=>x.actorId==="s").balance,6000);
});
test("resident physical purchases need confirmed presence when enabled, online purchases do not",()=>{
 const runKey="worldlife:w:s:test",event_description="Алина намерена оплатить товар";
 const event={world_id:worldId,event_type:"offscreen",event_key:runKey+":event:0",description:event_description,participant_ids:["a"],known_by:["a"],occurred_at:new Date(t).toISOString()};
 const proposal={actor_id:"a",kind:"purchase",category:"coffee",location_id:"cafe",event_description};
 const args={...base,realStart:t,runKey,eventCityAt:at=>at,proposals:[proposal],savedRows:[event],requirePresence:true};
 const balance=s=>s.accounts.find(x=>x.actorId==="a").balance;
 assert.equal(balance(advanceEconomy(args)),5000);
 const world={per_character:{a:{public_location_id:"cafecounter",public_location_at:new Date(t-60000).toISOString()}}};
 assert.equal(balance(advanceEconomy({...args,world})),4800);
 assert.equal(balance(advanceEconomy({...args,proposals:[{...proposal,category:"intimate_hygiene",location_id:"online_intimate"}]})),4550);
});
