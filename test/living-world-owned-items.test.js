import test from "node:test";
import assert from "node:assert/strict";
import {applyPlayerCommerceCart,applyCommerceAction,readOwnerCommerce,advanceResidentCommerce} from "../src/living-world/city-inventory.js";
const t=Date.parse("2026-12-07T12:00:00Z"),H=3600000,worldId="w";
const characters=[{id:"p",name:"Макс",age:30},{id:"s",name:"София",age:27}];
const base={worldId,characters,playerId:"p",cityMs:t,realMs:t,sequence:1};
const buy=lines=>applyPlayerCommerceCart({...base,lines,storeId:"mallshops",confirmedLocationId:"mallshops"});
const view=(previous,actorId="p",at=t+H)=>readOwnerCommerce({previous,worldId,actorId,cityMs:at,realMs:at});
function act(previous,action,n=1,extra={}){
 return applyCommerceAction({previous,worldId,characters,actorId:"p",cityMs:t+n,realMs:t+n,operationSource:"worldlife:w:player-item:"+n,action,...extra});
}
test("consumption decreases available quantity without changing receipt or allowing reuse",()=>{
 const r=buy([{sku:"groceries",quantity:2}]);assert.equal(r.ok,true);
 const item=view(r.commerce).items[0],action={kind:"consume",item_id:item.id,quantity:1};
 const a=act(r.commerce,action);assert.equal(a.ok,true);
 assert.equal(view(a.state).items[0].remaining,1);assert.equal(a.state.items[0].quantity,2);
 assert.equal(act(a.state,action).ok,false);
 assert.equal(act(a.state,{...action,quantity:2},2).ok,false);
 assert.equal(act(a.state,{kind:"offer_gift",item_id:item.id,recipient_id:"s"},2).ok,false);
 const b=act(a.state,action,2);assert.equal(b.ok,true);
 assert.equal(view(b.state).items.length,0);assert.equal(b.state.items.length,1);
 assert.equal(act(b.state,action,3).ok,false);
});
test("wardrobe changes only owned slots; private items not in visible outfit",()=>{
 const r=buy([{sku:"clothing",quantity:1},{sku:"shoes",quantity:1}]);assert.equal(r.ok,true);
 const clothing=view(r.commerce).items.find(i=>i.sku==="clothing");
 const a=act(r.commerce,{kind:"wear",item_id:clothing.id});assert.equal(a.ok,true);
 assert.deepEqual(view(a.state).visibleOutfit,[{sku:"clothing"}]);
 assert.equal(act(a.state,{kind:"offer_gift",item_id:clothing.id,recipient_id:"s"},2).ok,false);
 assert.equal(act(a.state,{kind:"remove",item_id:clothing.id},2,{actorId:"s"}).ok,false);
 const b=act(a.state,{kind:"remove",item_id:clothing.id},2);
 assert.equal(b.ok,true);assert.deepEqual(view(b.state).visibleOutfit,[]);
});
test("home storage needs trusted presence; stored goods cannot be used or gifted",()=>{
 const r=buy([{sku:"book",quantity:1}]);assert.equal(r.ok,true);
 const item=view(r.commerce).items[0];
 assert.equal(act(r.commerce,{kind:"store",item_id:item.id}).ok,false);
 const a=act(r.commerce,{kind:"store",item_id:item.id},1,{atOwnHome:true});
 assert.equal(a.ok,true);assert.equal(view(a.state).storedCount,1);
 assert.equal(act(a.state,{kind:"offer_gift",item_id:item.id,recipient_id:"s"},2).ok,false);
 assert.equal(act(a.state,{kind:"retrieve",item_id:item.id},2).ok,false);
 const b=act(a.state,{kind:"retrieve",item_id:item.id},2,{atOwnHome:true});assert.equal(b.ok,true);
 assert.equal(view(b.state).items[0].placement,"carried");
});
test("autonomous item operations reject player, unknown owner and unsaved evidence",()=>{
 const r=buy([{sku:"book",quantity:1}]);const item=view(r.commerce).items[0];
 const next=advanceResidentCommerce({previous:r.commerce,worldId,characters,cityMs:t+H,realMs:t+H,realStart:t,proposals:[{actor_id:"p",kind:"store",item_id:item.id,event_description:"Положил книгу дома"}],savedRows:[]});
 assert.deepEqual(next,r.commerce);
});
