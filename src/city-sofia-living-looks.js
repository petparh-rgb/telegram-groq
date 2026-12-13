export const sofiaLivingRoom = "homeliving";

export const sofiaLivingLooks = Object.freeze({
  "homeliving-sofia-couch-side": Object.freeze(["home-monochrome","Белая рубашка, белый топ и чёрные кожаные шорты с белым краем","София сидит боком на светлом диване"]),
  "homeliving-sofia-couch-stand": Object.freeze(["home-monochrome","Белая рубашка, белый топ и чёрные кожаные шорты с белым краем","София стоит рядом со светлым диваном"]),
  "homeliving-sofia-plaid": Object.freeze(["home-plaid-tied","Коричневая клетчатая рубашка, белый топ и светлые домашние шорты","София у окна"]),
  "homeliving-sofia-blue": Object.freeze(["home-blue-lounge","Голубая рубашка, белый топ и тёмно-синие шорты со светлой отделкой","София сидит у лампы"]),
  "homeliving-sofia-oat": Object.freeze(["home-oat-cardigan","Бежевый кардиган, кремовый топ и чёрные шорты","София в дверях гостиной"]),
  "homeliving-sofia-cherry": Object.freeze(["home-cherry-shirt","Вишнёвая атласная рубашка, чёрный топ и светлые шорты","София читает на диване"]),
});
export const sofiaLivingLook = key=>Object.hasOwn(sofiaLivingLooks,key)?sofiaLivingLooks[key]:null;

// Stable across reloads/polling and independent of real/game clocks.
export function chooseSofiaLivingComposition(storyId, keys, pose=null) {
  if(typeof storyId!=="string"||!storyId||keys.length!==6)return null;
  let hash=2166136261;
  for(const char of storyId)hash=Math.imul(hash^char.charCodeAt(0),16777619);
  const slot=(hash>>>0)%16;
  // Only these two photographs share an outfit. A pose must never select
  // another wardrobe or replace the ordinary cutout for this story.
  if(slot<4&&(pose==="sit"||pose==="stand"))return keys[pose==="sit"?0:1];
  return slot>=8?null:keys[slot<4?slot%2:slot-2];
}
