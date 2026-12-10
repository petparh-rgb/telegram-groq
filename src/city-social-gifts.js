import {createHash} from "node:crypto";
import {cityGiftArt} from "./city-gift-art.js";
import {readCityInventory} from "./living-world/city-inventory.js";
import {financeRoster} from "./living-world/finance-player.js";
import {readAssetRegistry} from "./living-world/property-assets.js";
import {readVacations} from "./living-world/vacation-flow.js";
import {CITY_COAST_VOUCHER} from "./living-world/vacation-config.js";
import {remainingQuantity} from "./living-world/owned-items.js";

const H=3600000, DAY=24*H, DELAY=2*H, MAX_AGE=3*DAY, RETENTION=7*DAY, LIMIT=24;
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/u.test(v);
const token=v=>typeof v==="string"&&/^[a-f0-9]{32}$/u.test(v);
const hash=(...args)=>createHash("sha256").update(JSON.stringify(args)).digest("hex").slice(0,32);

// Editorial copy is limited to ordinary illustrated gifts. Cars and vacations
// require separate confirmed experiences. Private handoffs do not enter the feed.
const copy=Object.freeze({
 flowers_order:["Букет","Не могу пройти мимо этого букета и не посмотреть ещё раз.","Иногда одна ваза меняет всё настроение комнаты."],
 gift_perfume_set:["Парфюмерный набор","С ароматами у меня так: открываю один, потом второй, а выбираю только на следующий день.","Теперь хочется спокойно разобрать каждый аромат, не смешивая всё сразу."],
 gift_photo_album:["Фотоальбом","Столько снимков в телефоне, а на бумаге почти ничего. Пора выбрать первые десять.","У фотоальбома пока ни одной фотографии. Первая страница, кажется, самая трудная."],
 flowers:["Цветы","Люблю, когда в комнате вдруг появляется цвет. Даже на фото настроение совсем другое.","Удивительно, как букет меняет комнату. А ведь всего одна ваза."],
 gift_silk_scarf:["Шёлковый платок","Вот вещь, из-за которой снова хочется носить самое простое чёрное платье.","Платок хорош уже тем, что к нему не нужно ничего подбирать."],
 gift_potted_plant:["Комнатное растение","Кто знает, как вовремя вспоминать про полив? Красивый горшок, кажется, ещё не делает меня садоводом.","С растением пока договор такой: оно растёт, а я учусь его не заливать."],
 gift_tea_set:["Чайный набор","Такой набор хочется оставить для вечеров, когда можно заварить чай и не смотреть на часы.","С этим набором, кажется, пора научиться не забывать чайник на плите."],
 notebook:["Блокнот","Обожаю новые блокноты. Только первую страницу почему-то всегда жалко.","Снова есть блокнот. На этот раз попробую не превращать его в список дел прямо с первой страницы."],
 board_game:["Настольная игра","Люблю игры, от которых не хочется сразу убирать коробку после первой партии.","Кто-нибудь вообще читает правила до конца или все разбираются уже по ходу?"],
 gift_coffee_set:["Кофейный набор","Утро стало интереснее. Теперь надо решить, с каких зёрен начать.","Новое пополнение для моих неспешных утр."],
 gift_earrings:["Серьги","Люблю маленькие украшения, под которые не нужно передумывать весь образ.","Кажется, для этих серёг даже повод не нужен."],
 gift_watch:["Часы","Впервые за долгое время хочется смотреть время не в телефоне.","Стараюсь реже доставать телефон. Тут такой способ подвернулся."],
 gift_headphones:["Наушники","Для первой прогулки с ними выбираю плейлист. Принимаю советы.","Осталось решить, что включить первым."],
 gift_instant_camera:["Камера","Теперь придётся думать, прежде чем нажать на кнопку. В этом и радость.","Первые кадры приберегу для чего-нибудь хорошего."],
 chocolate_box:["Шоколад","Считается ли выбор первой конфеты отдельным видом медитации?","Пожалуй, оставлю коробку на вечер. Может быть."],
 fruit_basket:["Корзина фруктов","Всё выглядит слишком красиво, чтобы сразу разобрать корзину.","Приятно, когда подарку сразу находится место на столе."],
 bracelet:["Браслет","Люблю такие детали: почти незаметно, но мне видно.","Есть вещи, которые сразу хочется носить каждый день."],
 scented_candle:["Свеча","Зажгу вечером, когда уже никуда не нужно идти.","Вот и повод на вечер выключить верхний свет."],
 weekend_bag:["Дорожная сумка","С такой сумкой уже хочется придумать, куда выбраться на выходные.","Хороший повод помечтать о короткой поездке."],
 book:["Книга","Пока не открыла, берегу на спокойный вечер.","Кажется, на ближайшие выходные у меня уже есть чтение."],

});
const specialCopy=Object.freeze({
 car_compact:["Моя машина","Город кажется немного другим, когда сама решаешь, где свернуть. Уже успела прокатиться."],
 car_business:["Моя новая машина","До сих пор улыбаюсь, когда вспоминаю, как села за руль этой машины."],
 car_luxury:["За рулём","Всё ещё привыкаю к мысли, что эта машина теперь моя. Уже успела выехать в город."],
 [CITY_COAST_VOUCHER]:["Кадр с побережья","Уже вернулась, а всё ещё хочется подольше смотреть на воду. Оставлю здесь один кадр из поездки."]
});
const scenes=Object.freeze({
 flowers_order:"gift-flowers-order",gift_perfume_set:"gift-perfume-set",gift_photo_album:"gift-photo-album",
 car_compact:"gift-car-compact",car_business:"gift-car-business",car_luxury:"gift-car-luxury",
 [CITY_COAST_VOUCHER]:"vacation-coast",
});
const isSofia=author=>String(author?.name??"").trim().toLowerCase()==="софия";
export const giftSocialSceneKeys=Object.freeze(Object.values(scenes));
export function giftSocialMedia(sku,author,availableScenes){
 const scene=isSofia(author)&&Object.hasOwn(scenes,sku)&&availableScenes?.has(scenes[sku])?scenes[sku]:null;
 if(scene)return {scene};
 if(!Object.hasOwn(specialCopy,sku)&&Object.hasOwn(cityGiftArt,sku))return {giftArt:sku};
 return null;
}
export function giftSocialCopy(sku,author){
 if(Object.hasOwn(specialCopy,sku))return specialCopy[sku];
 if(!Object.hasOwn(copy,sku)||!Object.hasOwn(cityGiftArt,sku))return null;
 const [title,sofia,resident]=copy[sku];
 return [title,isSofia(author)?sofia:resident];
}

function rowsOf(world,worldId){
 const ledger=world?.city_social_gift_posts;
 if(ledger==null)return [];
 if(ledger.version!==1||ledger.worldId!==worldId||!Array.isArray(ledger.posts)||ledger.posts.length>LIMIT)return null;
 const ids=new Set();
 for(const p of ledger.posts){
  if(!token(p?.id)||ids.has(p.id)||!key(p.authorId)||!giftSocialCopy(p.sku)||!stamp(p.at)||!stamp(p.recordedAt)||p.creditMax!==undefined&&p.creditMax!==true)return null;
  ids.add(p.id);
 }
 return ledger.posts;
}
export function readGiftSocialPosts({world,worldId,realMs,cityMs}){
 return (rowsOf(world,worldId)??[]).filter(p=>p.recordedAt<=realMs&&p.at<=cityMs&&realMs-p.recordedAt<=RETENTION);
}

// The feed never calls this reducer. Only the authoritative idle City
// tick can persist a resident's separate editorial decision.
export function hasGiftSocialWork(world,realMs){
 const gifts=world?.living_world_city_inventory?.gifts;
 const fresh=n=>stamp(n)&&realMs-n>=DELAY&&realMs-n<=MAX_AGE;
 const trips=world?.living_world_city_inventory?.assetTrips, vacations=world?.living_world_vacations?.records;
 return Array.isArray(gifts)&&gifts.some(g=>g?.status==="accepted"&&fresh(g.resolvedRealAt))||
  Array.isArray(trips)&&trips.some(t=>fresh(t?.realAt))||
  Array.isArray(vacations)&&vacations.some(v=>v?.status==="returned"&&fresh(v.returnedRealAt));
}

export function advanceGiftSocialPosts({world,worldId,roster,realMs,cityMs}){
 const previous=world?.living_world_city_inventory;
 if(!previous||!stamp(realMs)||!stamp(cityMs)||!Array.isArray(roster))return world;
 const ledger=rowsOf(world,worldId);
 if(!ledger||ledger.some(p=>p.recordedAt>realMs||realMs-p.recordedAt<DAY))return world;
 const inventory=readCityInventory(previous,worldId,cityMs,realMs);
 const player=financeRoster(roster,worldId,world.living_world_finance_player_id);
 if(!inventory||!player)return world;
 const authors=new Map(roster.filter(p=>key(p?.id)&&/^\d{1,3}$/u.test(String(p.age??"").trim())&&Number(p.age)>=18&&Number(p.age)<=120&&
   !["макс","max"].includes(String(p.name??"").trim().toLowerCase())).map(p=>[p.id,p]));
 const lastTransfers=new Map();
 for(const g of inventory.gifts)if(g.status==="accepted")lastTransfers.set(g.itemId,g);
 const items=new Map(inventory.items.map(i=>[i.id,i]));
 const published=new Set(ledger.map(p=>p.id));
 const candidates=[];
 function decide(author,sku,subjectId,eventAt){
  const age=realMs-eventAt,position=world.per_character?.[author.id];
  if(age<DELAY||age>MAX_AGE||position?.living_world_trip_id||position?.living_world_vacation_id)return;
  const id=hash(worldId,"gift-publication",subjectId);
  if(published.has(id)||ledger.some(p=>p.authorId===author.id&&realMs-p.recordedAt<3*DAY))return;
  // Stable selectivity, not a rising probability on every scheduler retry.
  if(!Object.hasOwn(specialCopy,sku)&&parseInt(id.slice(0,8),16)%(isSofia(author)?2:3)!==0)return;
  candidates.push({id,authorId:author.id,sku,at:Math.floor(cityMs/H)*H,recordedAt:realMs,
   ...(parseInt(id.slice(-2),16)%2===0?{creditMax:true}:{})});
 }
 for(const gift of lastTransfers.values()){
  const author=authors.get(gift.toId),item=items.get(gift.itemId);
  // Digital phone offer, resolved by the idle recipient rather than from
  // a narrative/private scene. Do not copy any of that evidence to a post.
  const offer=gift.evidenceKey?.slice(("worldlife:"+worldId+":phone:").length);
  if(gift.fromId!==player.playerId||!author||!item||item.ownerId!==gift.toId||remainingQuantity(item)<=0||
     !gift.evidenceKey?.startsWith("worldlife:"+worldId+":phone:")||!/^\d+$/u.test(offer)||
     gift.resolutionKey!=="worldlife:"+worldId+":gift-response:"+gift.id||
     !Object.hasOwn(copy,item.sku)||!giftSocialCopy(item.sku,author))continue;
  decide(author,item.sku,item.id,gift.resolvedRealAt);
 }
 const sofias=[...authors.values()].filter(isSofia);
 if(sofias.length===1){
  const [sofia]=sofias, registry=readAssetRegistry(inventory,worldId,cityMs,realMs);
  const ownTrips=registry?.trips.filter(t=>t.ownerId===sofia.id&&t.source.startsWith("worldlife:"+worldId+":own-drive:")&&
   ["center","centerparking","mall","mallparking","park","waterfront","cafe","restaurant","office"].includes(t.toId))??[];
  for(const a of registry?.rows??[]){
   if(a.ownerId!==sofia.id||a.kind!=="car"||!Object.hasOwn(scenes,a.sku))continue;
   const gift=registry.gifts.filter(g=>g.assetId===a.id&&g.status==="accepted").at(-1);
   if(!gift||gift.toId!==sofia.id||gift.fromId!==player.playerId)continue;
   const firstTrip=ownTrips.find(t=>t.assetId===a.id&&t.realAt>gift.resolvedRealAt&&t.departCityAt>=gift.resolvedCityAt);
   if(firstTrip)decide(sofia,a.sku,"car:"+a.id,firstTrip.realAt);
  }
  for(const vacation of readVacations(world,worldId,realMs,cityMs)??[]){
   if(vacation.actorId!==sofia.id||vacation.status!=="returned")continue;
   const g=inventory.gifts.find(g=>g.id===vacation.id);
   if(g?.fromId===player.playerId)decide(sofia,CITY_COAST_VOUCHER,"vacation:"+vacation.id,vacation.returnedRealAt);
  }
 }
 candidates.sort((a,b)=>a.id.localeCompare(b.id));
 return candidates.length?{...world,city_social_gift_posts:{version:1,worldId,posts:[...ledger,candidates[0]].slice(-LIMIT)}}:world;
}
