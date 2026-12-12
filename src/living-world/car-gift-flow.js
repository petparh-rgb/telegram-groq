import {getCityLocation,isSharedHomeLocation} from "../city-navigation.js";
import {confirmedSharedHome} from "../shared-home-presence.js";
import {readConfirmedPrivatePosition} from "../city-private-position.js";
import {projectWorldLocation} from "../city-world-location.js";
import {conversationGiftEvidence} from "./live-gift.js";
import {applyCarGift,readAssetRegistry} from "./property-assets.js";
import {applyCommerceAction} from "./city-inventory.js";
import {financeRoster} from "./finance-player.js";

import {CITY_COAST_VOUCHER} from "./vacation-config.js";
const adult=c=>/^\d{1,3}$/u.test(String(c?.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const responseDelay=5*60000;
export function isCarInUse(world,assetId,cityMs=0){
 const rides=world?.living_world_shared_transport?.rides;
 return Object.values(world?.living_world_execution?.journeys??{}).some(j=>j?.ownedCar?.assetId===assetId)||
   (Array.isArray(rides)&&rides.some(r=>r?.assetId===assetId&&(r.status==="in_transit"||["offered","accepted"].includes(r.status)&&cityMs<r.expiresAt)));
}
export function residentAtGiftLocation(world,character,locationId,realMs){
 if(!adult(character)||!getCityLocation(locationId)||!Number.isSafeInteger(realMs))return false;
 const now=new Date(realMs),person=world?.per_character?.[String(character.id)];
 if(!person||person.living_world_trip_id||person.living_world_vacation_id)return false;
 const row={world_state:world};
 const room=readConfirmedPrivatePosition(person,now);
 if(isSharedHomeLocation(locationId)){
  if(room?.locationId===locationId) return !person.shared_home_morning||confirmedSharedHome(row,character,now);
  // A building-only legacy marker applies only at the whole-building node.
  // Never treat it as proof of being in a particular room.
  return locationId==="home"&&!person.private_zone_id&&confirmedSharedHome(row,character,now);
 }
 if(room?.locationId===locationId)return true;
 return projectWorldLocation(row,character.id,now)?.locationId===locationId;
}
// The whole-house presence marker supports greeting her in the entrance,
 // not finding her in an arbitrary room. Explicit contradictory rooms win.
export function residentAtHomeKeyHandoff(world,character,locationId,realMs){
 if(!adult(character)||String(character.name).trim().toLowerCase()!=="софия"||!isSharedHomeLocation(locationId))return false;
 if(residentAtGiftLocation(world,character,locationId,realMs))return true;
 const person=world?.per_character?.[String(character.id)];
 return locationId==="homehall"&&!person?.private_zone_id&&
    confirmedSharedHome({world_state:world},character,new Date(realMs));
}
export function handCarKeysInStory(commerce,{world,worldId,actorId,recipient,assetId,cityMs,realMs,confirmedLocationId,conversation}){
 if(!residentAtHomeKeyHandoff(world,recipient,confirmedLocationId,realMs))return {ok:false,reason:"gift_recipient_not_here"};
 if(isCarInUse(world,assetId,cityMs))return {ok:false,reason:"car_gift_unavailable"};
 const offered=applyCarGift(commerce,{actorId,recipientId:conversation.recipientId,assetId,action:"offer",cityMs:cityMs-1,realMs:realMs-1,confirmedLocationId});
 if(!offered.ok)return offered;
 const gift=offered.state.assetGifts.at(-1);
 const accepted=applyCarGift(offered.state,{actorId:conversation.recipientId,giftId:gift.id,action:"accept",cityMs,realMs});
 if(!accepted.ok)return accepted;
 accepted.state.assetGifts.at(-1).resolutionKey=conversationGiftEvidence(worldId,conversation,gift.id);
 return {...accepted,giftId:gift.id};
}
export function playerGiftWorkDue(world,cityMs,realMs){
 const inv=world?.living_world_city_inventory;
 if(!inv)return false;
 return (Array.isArray(inv.assetGifts)&&inv.assetGifts.some(g=>g?.status==="pending"&&
   realMs>g.offeredRealAt&&cityMs-g.offeredCityAt>=responseDelay))||
  (Array.isArray(inv.gifts)&&inv.gifts.some(g=>g?.status==="pending"&&realMs-g.offeredRealAt>=60000));
}
/** Only the authoritative, idle city worker can record recipient decisions. */
export function advancePlayerGifts({world,worldId,characters,cityMs,realMs,occupiedIds=[]}={}){
 const previous=world?.living_world_city_inventory;
 if(!previous||!Array.isArray(previous.gifts)||(!previous.gifts.length&&!previous.assetGifts?.length)||!Array.isArray(occupiedIds))return world;
 const f=financeRoster(characters,worldId,world.living_world_finance_player_id);
 if(!f||!readAssetRegistry(previous,worldId,cityMs,realMs))return world;
 const adults=new Map(f.characters.filter(adult).map(p=>[String(p.id),p])),blocked=new Set(occupiedIds);
 let inventory=previous;
 for(const g of (previous.assetGifts??[]).filter(g=>g.status==="pending"&&g.fromId===f.playerId).slice(0,8)){
  const recipient=adults.get(g.toId);
  if(!recipient||blocked.has(g.toId)||realMs<=g.offeredRealAt||cityMs-g.offeredCityAt<responseDelay||
    (world.per_character?.[g.toId]?.living_world_trip_id||world.per_character?.[g.toId]?.living_world_vacation_id)||isCarInUse(world,g.assetId,cityMs))continue;
  const declined=inventory.assets.filter(a=>a.ownerId===g.toId&&a.kind==="car").length>=5;
  const r=applyCarGift(inventory,{actorId:g.toId,giftId:g.id,action:declined?"decline":"accept",cityMs,realMs});
  if(r.ok)inventory=r.state;
 }
 for(const g of previous.gifts.filter(g=>g.status==="pending"&&g.fromId===f.playerId&&previous.items?.find(i=>i.id===g.itemId)?.sku!==CITY_COAST_VOUCHER).slice(0,8)){
  if(!adults.has(g.toId)||blocked.has(g.toId)||(world.per_character?.[g.toId]?.living_world_trip_id||world.per_character?.[g.toId]?.living_world_vacation_id)||
      realMs-g.offeredRealAt<60000)continue;
  const r=applyCommerceAction({previous:inventory,worldId,characters:f.characters,actorId:g.toId,cityMs,realMs,
    action:{kind:"accept_gift",gift_id:g.id},operationSource:"worldlife:"+worldId+":gift-response:"+g.id});
  if(r.ok)inventory=r.state;
 }
 if(inventory===previous)return world;
 const revision=world.living_world_phone_revision??0;
 if(!Number.isSafeInteger(revision)||revision<0||revision>=Number.MAX_SAFE_INTEGER)return world;
 return {...world,living_world_phone_revision:revision+1,living_world_city_inventory:inventory};
}
