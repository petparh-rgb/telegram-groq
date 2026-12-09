import test from "node:test";
import assert from "node:assert/strict";
import {advanceFinancialMemory} from "../src/living-world/financial-psychology.js";
import {applyPlayerCommerceCart, applyCommerceAction, readOwnerCommerce} from "../src/living-world/city-inventory.js";
import {advanceFamilyRequests} from "../src/living-world/family-requests.js";
import {applyCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {financeRoster} from "../src/living-world/finance-player.js";
import {buildFinancialRelationshipContext,buildFinancialRelationshipContexts} from "../src/living-world/financial-relationship-context.js";

const t=Date.parse("2026-12-07T12:00:00Z");
const worldId="fixture-world";
const npcs=[
 {id:"s",name:"София",age:27,financial_profile:{financial_independence:90,gift_appreciation:25,generosity:20}},
 {id:"a",name:"Алина",age:26,financial_profile:{financial_independence:20,gift_appreciation:90,generosity:90}},
 {id:"v",name:"Виктория",age:25},
];
const chars=financeRoster(npcs,worldId).characters;
const base={worldId,characters:npcs,confirmedLocationId:"center"};
function apply(world,revision,action,payload,offset) {
 const result=applyCommercePhoneAction({...base,world,cityMs:t+offset,realMs:t+offset,request:{action,revision,payload}});
 assert.equal(result.ok,true,result.reason);
 return result.world;
}
function context(world,character,offset=5) {
 return buildFinancialRelationshipContext({world,worldId,character,characters:chars,cityMs:t+offset,realMs:t+offset});
}

test("the same economic action can produce different hints without sharing private balances or another's memory",()=>{
 let world=apply({},0,"transfer",{recipientId:"s",amount:1234},0);
 assert.equal(context(world,npcs[1]),"");
 world=apply(world,1,"transfer",{recipientId:"a",amount:567},1);
 const sofia=context(world,npcs[0]);
 const alina=context(world,npcs[1]);
 assert.match(sofia,/Получена финансовая помощь от «Макс»/);
 assert.match(sofia,/Самостоятельность важна/);
 assert.doesNotMatch(sofia,/Алина|1234|567|можно увидеть щедрость/);
 assert.match(alina,/можно увидеть щедрость/);
 assert.doesNotMatch(alina,/София|1234|567|Самостоятельность важна/);
 assert.equal(context(world,npcs[2]),"");
 assert.equal(context(world,chars.find(x=>x.name==="Макс")),"");
 assert.deepEqual(Object.keys(buildFinancialRelationshipContexts({world,worldId,characters:chars,cityMs:t+5,realMs:t+5,occupiedIds:["s"]})),["a"]);
});

test("a request or pledge is not payment; matching receipt establishes fulfillment only for requester",()=>{
 const runKey="worldlife:"+worldId+":test";
 const description="София решила попросить оплатить одежду.";
 const requests=advanceFamilyRequests({
   worldId,characters:chars,cityMs:t,realMs:t,realStart:t,runKey,eventCityAt:ms=>ms,
   proposals:[{actor_id:"s",store_id:"online_market",lines:[{sku:"clothing",quantity:1}],event_description:description}],
   savedRows:[{world_id:worldId,event_type:"offscreen",event_key:runKey+":event:0",description,participant_ids:["s"],known_by:["s"],occurred_at:new Date(t).toISOString()}],
 });
 assert.equal(requests.items.length,1);
 const requestId=requests.items[0].id;
 let world={living_world_family_requests:requests};
 assert.equal(context(world,npcs[0]),"");
 world=apply(world,0,"promise",{requestId},1);
 assert.match(context(world,npcs[0]),/оплата пока не подтверждена/);
 assert.doesNotMatch(context(world,npcs[0]),/выполнил|clothing|1950/);
 assert.equal(context(world,npcs[1]),"");
 const declined=apply(world,1,"pay_request",{requestId,decision:"decline"},2);
 assert.match(context(declined,npcs[0]),/получен отказ/);
 assert.doesNotMatch(context(declined,npcs[0]),/оплата пока не подтверждена|Обещание оплатить выполнил/);
 world=apply(world,1,"pay_request",{requestId,decision:"pay"},2);
 const sofia=context(world,npcs[0]);
 assert.match(sofia,/Обещание оплатить выполнил персонаж «Макс»/);
 assert.match(sofia,/Просьбу об оплате выполнил персонаж «Макс»/);
 assert.doesNotMatch(sofia,/пока не подтверждена|clothing|1950/);
 assert.equal(context(world,npcs[1]),"");
 assert.equal(buildFinancialRelationshipContext({world,worldId:"wrong-world",character:npcs[0],characters:chars,cityMs:t+5,realMs:t+5}),"");
});

test("offering a gift is not owning or accepting it, and only acceptance supplies the recipient's memory",()=>{
 const senderId=chars.find(x=>x.name==="Макс").id;
 const baseTransfer={worldId,characters:chars,cityMs:t,realMs:t,sequence:1};
 const bought=applyPlayerCommerceCart({...baseTransfer,playerId:senderId,lines:[{sku:"book",quantity:1}],
   storeId:"mallshops",confirmedLocationId:"mallshops"});
 assert.equal(bought.ok,true);
 const items=readOwnerCommerce({previous:bought.commerce,worldId,actorId:senderId,cityMs:t,realMs:t});
 const offered=applyCommerceAction({...baseTransfer,previous:bought.commerce,actorId:senderId,
   realMs:t+1,action:{kind:"offer_gift",item_id:items.items[0].id,recipient_id:"a"}});
 assert.equal(offered.ok,true);
 const project=commerce => ({living_world_financial_memory:advanceFinancialMemory({...baseTransfer,
   economy:bought.state,commerce,realMs:t+2})});
 assert.equal(context(project(offered.state),npcs[1]),"");
 const accepted=applyCommerceAction({...baseTransfer,previous:offered.state,actorId:"a",realMs:t+2,
   action:{kind:"accept_gift",gift_id:offered.state.gifts[0].id}});
 assert.equal(accepted.ok,true);
 const hints=context(project(accepted.state),npcs[1]);
 assert.match(hints,/Принят подарок от «Макс»/);
 assert.match(hints,/Уместный подарок/);
 assert.doesNotMatch(hints,/book|500|\b[a-f0-9]{32}\b/);
 assert.equal(context(project(accepted.state),npcs[0]),"");
});
