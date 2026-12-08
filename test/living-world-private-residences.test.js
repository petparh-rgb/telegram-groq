import test from "node:test";
import assert from "node:assert/strict";
import {enableMaxImba} from "../src/living-world/city-economy.js";
import {applyPlayerCommerceCart,readOwnerCommerce,applyCommerceAction} from "../src/living-world/city-inventory.js";
import {applyResidenceAction,residenceAccess,readResidenceView,advanceResidentResidences} from "../src/living-world/private-residences.js";
const t=Date.parse("2026-12-07T12:00:00Z"),DAY=86400000,worldId="w";
const characters=[{id:"p",name:"Макс",age:30},{id:"s",name:"София",age:27},{id:"a",name:"Алина",age:26}];
const base={worldId,characters,playerId:"p",cityMs:t,realMs:t};
function fixture(){
 const capital=enableMaxImba({...base,sequence:1});
 const home=applyPlayerCommerceCart({...base,previous:capital.state,sequence:2,cityMs:t+1,realMs:t+1,lines:[{sku:"apartment",quantity:1}],storeId:"online_property"});
 assert.equal(home.ok,true);
 const furniture=applyPlayerCommerceCart({...base,previous:home.state,commerce:home.commerce,sequence:3,cityMs:t+2,realMs:t+2,lines:[{sku:"household",quantity:1}],storeId:"mallshops",confirmedLocationId:"mallshops"});
 assert.equal(furniture.ok,true);
 return {commerce:furniture.commerce,propertyId:home.commerce.assets[0].id,itemId:furniture.commerce.items[0].id};
}
const args=(f,n,actorId,action,previous,extra={})=>({...base,commerce:f.commerce,actorId,cityMs:t+n,realMs:t+n,action:{property_id:f.propertyId,...action},previous,source:"worldlife:w:residence:"+n,...extra});
test("private ownership, invitations and keys do not imply entry; only recipient accepts",()=>{
 const f=fixture(),check=(previous,actorId,n=10)=>residenceAccess({...base,commerce:f.commerce,previous,actorId,propertyId:f.propertyId,cityMs:t+n,realMs:t+n});
 assert.equal(check(undefined,"p"),true);assert.equal(check(undefined,"s"),false);
 assert.equal(applyResidenceAction(args(f,3,"s",{kind:"invite",guest_id:"a"})).ok,false);
 const offer=applyResidenceAction(args(f,3,"p",{kind:"offer_key",guest_id:"s"}));assert.equal(offer.ok,true);
 const id=offer.state.grants[0].id;assert.equal(check(offer.state,"s"),false);
 assert.equal(applyResidenceAction(args(f,4,"a",{kind:"accept",grant_id:id},offer.state)).ok,false);
 const accepted=applyResidenceAction(args(f,4,"s",{kind:"accept",grant_id:id},offer.state));assert.equal(accepted.ok,true);
 assert.equal(check(accepted.state,"s"),true);assert.equal(check(accepted.state,"s",31*DAY),false);
 assert.equal(accepted.state.presence.length,0);
 assert.equal(applyResidenceAction(args(f,5,"s",{kind:"enter"},accepted.state,{confirmedDistrict:"residential"})).ok,false);
 const entered=applyResidenceAction(args(f,5,"s",{kind:"enter"},accepted.state,{confirmedDistrict:"residential",allowNavigation:true}));
 assert.equal(entered.ok,true);assert.equal(entered.state.presence[0].roomId,"hall");
 const revoked=applyResidenceAction(args(f,6,"p",{kind:"revoke",grant_id:id},entered.state));assert.equal(revoked.ok,true);
 assert.equal(check(revoked.state,"s"),false);
 assert.equal(applyResidenceAction(args(f,7,"s",{kind:"move_room",room_id:"kitchen"},revoked.state,{allowNavigation:true})).ok,false);
 assert.equal(applyResidenceAction(args(f,7,"s",{kind:"exit"},revoked.state,{allowNavigation:true})).ok,true);
});
test("furnishings use a real purchased item and remain at the exact property",()=>{
 const f=fixture();
 const enter=applyResidenceAction(args(f,3,"p",{kind:"enter"},undefined,{allowNavigation:true,confirmedDistrict:"residential"}));assert.equal(enter.ok,true);
 const room=applyResidenceAction(args(f,4,"p",{kind:"move_room",room_id:"living_room"},enter.state,{allowNavigation:true}));assert.equal(room.ok,true);
 const done=applyResidenceAction(args(f,5,"p",{kind:"furnish",item_id:f.itemId},room.state));assert.equal(done.ok,true);
 const view=readResidenceView({...base,previous:done.state,commerce:done.commerce,actorId:"p",cityMs:t+5,realMs:t+5});
 assert.equal(view.homes[0].furnishings[0].room_id,"living_room");
 assert.equal(readOwnerCommerce({...base,previous:done.commerce,actorId:"p",cityMs:t+5,realMs:t+5}).items[0].usage.storageId,f.propertyId);
 const wrong=applyCommerceAction({...base,previous:done.commerce,actorId:"p",cityMs:t+6,realMs:t+6,action:{kind:"retrieve",item_id:f.itemId},atOwnHome:true,operationSource:"worldlife:w:wrong-home"});
 assert.equal(wrong.ok,false);
 const got=applyResidenceAction(args({...f,commerce:done.commerce},6,"p",{kind:"remove_furnishing",item_id:f.itemId},done.state));assert.equal(got.ok,true);
 assert.equal(got.state.furnishings.length,0);
});
test("rooms and ordinary domestic activity are owner-scoped; no invented navigation",()=>{
 const f=fixture(),entered=applyResidenceAction(args(f,3,"p",{kind:"enter"},undefined,{allowNavigation:true,confirmedDistrict:"residential"}));
 assert.equal(applyResidenceAction(args(f,4,"p",{kind:"move_room",room_id:"garden"},entered.state,{allowNavigation:true})).ok,false);
 assert.equal(applyResidenceAction(args(f,4,"p",{kind:"home_activity",activity:"cook"},entered.state)).ok,false);
 const kitchen=applyResidenceAction(args(f,4,"p",{kind:"move_room",room_id:"kitchen"},entered.state,{allowNavigation:true}));
 const cooked=applyResidenceAction(args(f,5,"p",{kind:"home_activity",activity:"cook"},kitchen.state));assert.equal(cooked.ok,true);
 const other=readResidenceView({...base,previous:cooked.state,commerce:f.commerce,actorId:"a",cityMs:t+6,realMs:t+6});
 assert.equal(other.homes.length,0);assert.equal(other.activities.length,0);assert.equal(other.presence,null);
 const next=advanceResidentResidences({...base,previous:cooked.state,commerce:f.commerce,cityMs:t+6,realMs:t+6,realStart:t,proposals:[{actor_id:"p",kind:"home_activity",property_id:f.propertyId,activity:"cook",event_description:"Приготовил еду"}],savedRows:[]});
 assert.deepEqual(next.state,cooked.state);
});
