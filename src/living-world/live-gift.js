import {CITY_CATALOG} from "./city-catalog.js";
import {CITY_COAST_VOUCHER} from "./vacation-config.js";

const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const typeOk=type=>type==="story"||type==="call";
export const validGiftConversation=(type,id)=>typeOk(type)&&typeof id==="string"&&idPattern.test(id);
export const canRespondLiveToItem=sku=>Boolean(CITY_CATALOG[sku]?.kind==="goods"&&!CITY_CATALOG[sku].adultOnly&&sku!==CITY_COAST_VOUCHER);
export function conversationGiftEvidence(worldId,conversation,giftId){
  return "worldlife:"+worldId+":livegift:"+conversation.type+":"+conversation.id+":"+giftId;
}
function reactionText(sku,type,variant){
  if(sku==="flowers_order"){
    if(type==="call")return "Спасибо, Макс. Ты меня правда порадовал. Как увидимся, расскажешь, как выбирал букет?";
    return variant
      ? "София принимает букет и на секунду прячет улыбку за цветами. «Спасибо, Макс. Так вот почему ты улыбался»."
      : "София берёт букет обеими руками и улыбается. «Зай, спасибо. Какой красивый! Дай я минутку просто на него посмотрю».";
  }
  if(sku==="book")return type==="call"?"Книга? Спасибо, Макс. Мне уже любопытно, почему ты выбрал именно её.":"София проводит пальцем по обложке. «Спасибо, Макс. А что тебя в ней зацепило?»";
  return type==="call"?"Спасибо, Макс. Приятно, что ты выбрал это для меня.":"София принимает подарок и улыбается. «Спасибо, Макс. Не ожидала, но мне очень приятно».";
}
export function projectLiveGiftReactions(world,worldId,type,id,recipientId){
  if(!validGiftConversation(type,id))return [];
  const inv=world?.living_world_city_inventory;
  if(!Array.isArray(inv?.gifts)||!Array.isArray(inv?.items))return [];
  const items=new Map(inv.items.map(item=>[item.id,item.sku]));
  return inv.gifts.filter(g=>g.status==="accepted"&&g.toId===recipientId&&Number.isSafeInteger(g.resolvedRealAt)&&
      g.resolvedRealAt>0&&g.resolvedRealAt<=8640000000000000&&
      g.resolutionKey===conversationGiftEvidence(worldId,{type,id},g.id)&&canRespondLiveToItem(items.get(g.itemId)))
    .slice(-12).map(g=>({id:g.id,text:reactionText(items.get(g.itemId),type,parseInt(g.id.slice(-1),16)%2),createdAt:new Date(g.resolvedRealAt).toISOString()}));
}

export function mergeGiftConversationLines(messages,reactions){
  if(!reactions.length)return messages;
  return [...messages,...reactions].sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt)).slice(-60);
}
