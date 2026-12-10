import {getCityLocation} from "../city-navigation.js";
import {readAssetRegistry,planOwnedCarRoute} from "./property-assets.js";
import {readCityInventory} from "./city-inventory.js";
import {findDecisionRoute} from "./resident-planner.js";
import {isCarInUse} from "./car-gift-flow.js";

const STEP=5*60000,DAY=86400000;
const sofia=c=>String(c?.name??"").trim().toLocaleLowerCase("ru-RU")==="софия"&&
  /^\d{1,3}$/.test(String(c?.age??"").trim())&&Number(c.age)>=18&&Number(c.age)<=120;
const maxAge=30*DAY;
const practicalUses=Object.freeze({
  gift_watch:"взять часы на встречу",
  gift_earrings:"выбрать серьги к подходящему наряду",
  gift_perfume_set:"воспользоваться парфюмом перед выходом",
  gift_headphones:"взять наушники в зал или на прогулку",
  gift_instant_camera:"взять камеру на прогулку и предложить сделать снимок",
  gift_silk_scarf:"надеть платок на прогулку",
  weekend_bag:"собрать вещи в сумку перед поездкой",
});
const acceptedGift=(ledger,asset,actorId)=>ledger.gifts.filter(g=>g.assetId===asset.id&&g.status==="accepted").at(-1)?.toId===actorId;

// The car is still at its real parking node. This is merely the first walking
// step toward it; the ordinary executor confirms walking and driving separately.
export function planSofiaGiftCarPickup({world,ledger,character,fromId,toId,cityMs,allowed,planStillFits}){
 if(!sofia(character)||!ledger||!world||typeof allowed!=="function"||typeof planStillFits!=="function")return null;
 const actorId=String(character.id);
 const onFoot=findDecisionRoute(fromId,toId,cityMs,{entryAllowed:allowed});
 if(onFoot.length<4)return null;
 const choices=[];
 for(const a of ledger.rows){
   if(a.kind!=="car"||a.ownerId!==actorId||!acceptedGift(ledger,a,actorId)||isCarInUse(world,a.id,cityMs))continue;
   const path=findDecisionRoute(fromId,a.parkedAt,cityMs,{entryAllowed:allowed});
   // The existing executor handles cars here or one edge from here.
   if(path.length!==3||!path.every(allowed)||path.includes(toId))continue;
   const route=planOwnedCarRoute(world.living_world_city_inventory,{actorId,assetId:a.id,fromId:a.parkedAt,toId,cityMs:cityMs+2*STEP});
   if(!route||!route.route.every(allowed)||route.earliestArrivalAt>cityMs+(onFoot.length+1)*STEP||!planStillFits(route.earliestArrivalAt))continue;
   choices.push({step:path[1],arrivesAt:route.earliestArrivalAt,assetId:a.id});
 }
 return choices.sort((a,b)=>a.arrivesAt-b.arrivesAt||a.assetId.localeCompare(b.assetId))[0]?.step??null;
}

// A deterministic personal-memory projection only. Never put this in public
// descriptions or inject it into another resident's context.
export function formatSofiaGiftImpact({world,worldId,character,cityMs,realMs}={}){
 if(!sofia(character)||!world?.living_world_city_inventory)return "";
 const ledger=readAssetRegistry(world.living_world_city_inventory,worldId,cityMs,realMs);
 if(!ledger)return "";
 const inventory=readCityInventory(world.living_world_city_inventory,worldId,cityMs,realMs);
 if(!inventory)return "";
 const actorId=String(character.id),lines=[];
 const cars=ledger.rows.filter(a=>a.ownerId===actorId&&a.kind==="car"&&acceptedGift(ledger,a,actorId));
 const car=cars.find(a=>!ledger.gifts.some(g=>g.assetId===a.id&&g.status==="pending"));
 if(car){
   const gift=ledger.gifts.filter(g=>g.assetId===car.id&&g.status==="accepted").at(-1);
   const drove=ledger.trips.filter(t=>t.ownerId===actorId&&t.assetId===car.id&&t.departCityAt>=gift.resolvedCityAt).at(-1);
   if(world.living_world_finance_player_id&&gift.fromId===world.living_world_finance_player_id)
     lines.push("Эту машину тебе подарил Макс. Это уже состоявшийся подарок из твоей жизни: не разыгрывай вручение заново.");
   if(cityMs>=car.nextServiceAt)lines.push("У тебя есть подаренная машина; ей требуется обслуживание, поездку пока не обещай.");
   else lines.push("У тебя есть подаренная машина: можно самой воспользоваться ею по подходящему маршруту.");
   if(drove)lines.push("Последняя подтверждённая поездка на ней: "+getCityLocation(drove.fromId).name+" → "+getCityLocation(drove.toId).name+".");
   else lines.push("Твоя поездка на этой машине пока не подтверждена.");
 }
 const owned=new Map(inventory.items.filter(i=>i.ownerId===actorId).map(i=>[i.id,i]));
 const seen=new Set();
 for(const gift of [...inventory.gifts].reverse()){
   const item=owned.get(gift.itemId);
   if(!item||!Object.hasOwn(practicalUses,item.sku)||gift.status!=="accepted"||gift.toId!==actorId||
      realMs-gift.resolvedRealAt>maxAge||seen.has(item.sku)||inventory.gifts.some(g=>g.itemId===item.id&&g.status==="pending"))continue;
   if(inventory.gifts.filter(g=>g.itemId===item.id&&g.status==="accepted").at(-1)!==gift)continue;
   seen.add(item.sku);
   lines.push("Ты получила подарок, которым можешь воспользоваться: "+practicalUses[item.sku]+". Это возможность, а не уже совершённое действие.");
   if(seen.size===2)break;
 }
 return lines.length?["Подарки, которыми ты вправе распоряжаться в своей повседневной жизни:",...lines,
  "Упоминай только по делу. Не выдумывай поездки или использование вещи. Подарок не изменяет чувства, согласие или долг."].join("\n"):"";
}
