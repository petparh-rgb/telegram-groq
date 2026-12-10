import {conversationGiftEvidence,validGiftConversation} from "./live-gift.js";
import {ASSET_TYPES} from "./property-assets.js";

export function sofiaAcceptedStoryCar({world,worldId,storyId,sofiaId,turnAt}={}){
 if(!validGiftConversation("story",storyId)||!Number.isFinite(turnAt))return null;
 const inv=world?.living_world_city_inventory;
 if(inv?.worldId!==worldId||!Array.isArray(inv.assetGifts)||!Array.isArray(inv.assets))return null;
 for(const gift of inv.assetGifts.slice(-20).reverse()){
   if(gift?.status!=="accepted"||gift.toId!==sofiaId||gift.fromId!==world.living_world_finance_player_id||
     !Number.isSafeInteger(gift.resolvedRealAt)||gift.resolvedRealAt>turnAt||
     gift.resolutionKey!==conversationGiftEvidence(worldId,{type:"story",id:storyId},gift.id))continue;
   const asset=inv.assets.find(a=>a.id===gift.assetId&&a.ownerId===sofiaId&&ASSET_TYPES[a.sku]?.kind==="car");
   if(asset)return {name:ASSET_TYPES[asset.sku].name,acceptedAt:gift.resolvedRealAt};
 }
 return null;
}
export function birthdayCarGiftReply(car,text,turnAt,alreadyAcknowledged=false){
 if(!car||alreadyAcknowledged||turnAt-car.acceptedAt>30*60000||turnAt<car.acceptedAt)return null;
 const t=String(text||"").normalize("NFC").toLowerCase();
 if(!/на день рождения|на др(?:[\s.!?]|$)/u.test(t)||
    !/(?:это|машин\p{L}*|ключ\p{L}*)\s+(?:тебе|для тебя|в подарок)|подар\p{L}*\s+(?:тебе\s+|заранее\s+)?(?:машин\p{L}*|ключ\p{L}*)/u.test(t))return null;
 return "София смотрит на ключи, потом на Макса. «Так это мне на день рождения? Зай, спасибо. Я вообще не ожидала. Пойдём посмотрим на неё вместе?»";
}
export function describeStoryCarGift(car){
 return car?"ПОДТВЕРЖДЁННЫЙ ФАКТ ТЕКУЩЕЙ СЦЕНЫ: даритель — Макс, получатель — София. Макс подарил Софии автомобиль («"+car.name+"»). София уже взяла ключи, машина теперь её. София может поблагодарить Макса, но не наоборот за этот подарок. Не разыгрывай вручение повторно. Реагируй на последние слова Макса и не возвращайся к старым репликам из звонка. Если Макс говорит, что подарок на день рождения, София может отреагировать на это как на новый факт. Не придумывай поездки или действия Макса.":"";
}
