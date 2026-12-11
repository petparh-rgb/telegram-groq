import test from "node:test";
import assert from "node:assert/strict";
import {enableMaxImba,readPlayerWallet,MAX_IMBA_CAPITAL,advanceEconomy} from "../src/living-world/city-economy.js";
import {advanceFamilyRequests,resolveFamilyRequest} from "../src/living-world/family-requests.js";
import {readOwnerCommerce} from "../src/living-world/city-inventory.js";
const t=Date.parse("2026-12-07T12:00:00Z"),H=3600000,worldId="w";
const characters=[{id:"p",name:"Макс",age:30},{id:"s",name:"София",age:27},{id:"a",name:"Алина",age:26}];
const base={worldId,characters,playerId:"p",cityMs:t,realMs:t,sequence:1};
test("imba adds one hundred million fictional credits once, only to Max",()=>{
 const r=enableMaxImba(base);
 assert.equal(r.ok,true);
 assert.equal(readPlayerWallet({...base,previous:r.state}).balance,100005000);
 assert.equal(r.receipt.amount,MAX_IMBA_CAPITAL);
 assert.equal(enableMaxImba({...base,previous:r.state,realMs:t+1,sequence:2}).ok,false);
 assert.equal(enableMaxImba({...base,playerId:"s"}).ok,false);
 const economy=advanceEconomy({...base,previous:r.state,realStart:t,realMs:t+1});
 assert.equal(economy.accounts.find(a=>a.actorId==="s").balance,5000);
});
function request(){
 const runKey="worldlife:w:story:run",event_description="София решила попросить оплатить заказ";
 return advanceFamilyRequests({...base,realStart:t,eventCityAt:at=>at,runKey,proposals:[{actor_id:"s",store_id:"online_market",lines:[{sku:"clothing",quantity:1}],event_description}],savedRows:[{world_id:worldId,event_type:"offscreen",event_key:runKey+":event:0",description:event_description,participant_ids:["s"],known_by:["s"],occurred_at:new Date(t).toISOString()}]});
}
test("request itself does not spend money; explicit payment charges Max and gives Sofia the order",()=>{
 const requests=request(),r=enableMaxImba(base);
 assert.equal(requests.items.length,1);assert.equal(requests.items[0].total,1950);
 const args={...base,requests,previous:r.state,requestId:requests.items[0].id,decision:"pay",sequence:2,cityMs:t+H,realMs:t+H};
 const paid=resolveFamilyRequest(args);
 assert.equal(paid.ok,true);
 assert.equal(paid.requests.items[0].status,"paid");
 assert.equal(readPlayerWallet({...base,previous:paid.state,realMs:t+H}).balance,100003050);
 const view=actorId=>readOwnerCommerce({previous:paid.commerce,worldId,actorId,cityMs:t+H,realMs:t+H});
 assert.equal(view("s").orders.length,1);
 assert.equal(view("p").orders.length,0);
 assert.equal(resolveFamilyRequest({...args,requests:paid.requests,previous:paid.state,commerce:paid.commerce,sequence:3,realMs:t+H+1}).ok,false);
});
test("decline or insufficient funds leaves both ledgers unchanged",()=>{
 const requests=request(),args={...base,requests,requestId:requests.items[0].id,cityMs:t+H,realMs:t+H};
 const declined=resolveFamilyRequest({...args,decision:"decline"});
 assert.equal(declined.ok,true);assert.equal(declined.state,undefined);assert.equal(declined.requests.items[0].status,"declined");
 assert.equal(resolveFamilyRequest({...args,decision:"pay",playerId:"s"}).ok,false);
 assert.equal(resolveFamilyRequest({...args,decision:"pay",cityMs:t+49*H,realMs:t+49*H}).ok,false);
});

test("owner-authorized billions credit preserves the prior wealth ledger and validates exact balance",async()=>{
 const {MAX_OWNER_WEALTH,readEconomyAccounts}=await import("../src/living-world/city-economy.js");
 const {createHash}=await import("node:crypto");
 const worldId="billions-test", playerId="max", at=Date.UTC(2026,11,11);
 const characters=[{id:playerId,name:"Макс",age:30}];
 const seed=enableMaxImba({worldId,playerId,characters,realMs:at,cityMs:at,sequence:1});
 assert.ok(seed.ok);
 const a=seed.state.accounts[0];
 const amount=MAX_OWNER_WEALTH-a.balance,eventKey="worldlife:"+worldId+":max-owner-wealth:"+playerId;
 const id=createHash("sha256").update(JSON.stringify([worldId,playerId,eventKey])).digest("hex").slice(0,32);
 const updated={...a,balance:MAX_OWNER_WEALTH,ownerWealthGrant:amount,playerSequence:2,lastRealAt:at+1,journal:[...a.journal,
  {id,eventKey,kind:"capital",category:"owner_wealth",amount,balanceAfter:MAX_OWNER_WEALTH,realAt:at+1,cityAt:at+1}]};
 const previous={...seed.state,accounts:[updated]};
 assert.equal(readPlayerWallet({previous,worldId,characters,playerId,realMs:at+1}).balance,MAX_OWNER_WEALTH);
 assert.equal(readEconomyAccounts({...previous,accounts:[{...updated,ownerWealthGrant:amount+1}]},worldId,at+1),null);
});
