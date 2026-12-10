import {createHash} from "node:crypto";
import {citySofiaId} from "../city-sofia-wardrobe.js";
import {cityClockPending,readCityClock} from "../city-clock.js";
import {readCityInventory} from "./city-inventory.js";
import {CITY_CATALOG} from "./city-catalog.js";
import {CITY_COAST_VOUCHER} from "./vacation-config.js";

const maxAge=2*60*60*1000;
const openers={
  flowers_order:"Зай, я всё любуюсь твоим букетом. Какой же он красивый. Спасибо, что подумал обо мне. Хотела сказать это тебе сама.",
  book:"Макс, спасибо за книгу. Я уже полистала её. А ты сам её читал?",
};
const itemCanCall=sku=>Object.hasOwn(CITY_CATALOG,sku)&&!CITY_CATALOG[sku].adultOnly&&sku!==CITY_COAST_VOUCHER;
const marker=/^\[city_gift_thanks:([a-z0-9_]{1,60})\]/;
export function giftThanksOpening(context,callerId){
  if(callerId!==citySofiaId)return null;
  const sku=marker.exec(String(context||""))?.[1];
  if(!sku||!itemCanCall(sku))return null;
  return openers[sku]||"Макс, спасибо за подарок. Мне было очень приятно. Я решила не писать, а сказать тебе сама.";
}
export function selectGiftThanksCalls(world,worldId,realMs,cityMs){
  if(!world||cityClockPending(world)||readCityClock(world.city_clock)?.paused||
    world.pending_incoming_call||typeof world.living_world_finance_player_id!=="string")return [];
  const inv=readCityInventory(world.living_world_city_inventory,worldId,cityMs,realMs);
  if(!inv)return [];
  const items=new Map(inv.items.map(i=>[i.id,i.sku]));
  return inv.gifts.filter(g=>g.status==="accepted"&&g.fromId===world.living_world_finance_player_id&&
    g.toId===citySofiaId&&g.resolvedRealAt>=realMs-maxAge&&g.resolvedRealAt<=realMs&&
    Boolean(g.resolutionKey&&!g.resolutionKey.startsWith("worldlife:"+worldId+":livegift:"))&&itemCanCall(items.get(g.itemId)))
    .sort((a,b)=>b.resolvedRealAt-a.resolvedRealAt).slice(0,5).map(g=>{
      const sku=items.get(g.itemId),hex=createHash("sha256").update("city-gift-thanks:"+worldId+":"+g.id).digest("hex");
      const id=hex.slice(0,8)+"-"+hex.slice(8,12)+"-5"+hex.slice(13,16)+"-a"+hex.slice(17,20)+"-"+hex.slice(20,32);
      return {id,giftId:g.id,context:"[city_gift_thanks:"+sku+"] София сама позвонила Максу, чтобы поблагодарить его за подарок: "+CITY_CATALOG[sku].name+"."};
    });
}
