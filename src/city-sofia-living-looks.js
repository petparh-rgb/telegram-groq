export const sofiaLivingRoom = "homeliving";

export const sofiaLivingLooks = Object.freeze({
  "homeliving-sofia-couch-side": Object.freeze(["home-monochrome","Белая рубашка, белый топ и чёрные кожаные шорты с белым краем","София сидит боком на светлом диване"]),
  "homeliving-sofia-couch-stand": Object.freeze(["home-monochrome","Белая рубашка, белый топ и чёрные кожаные шорты с белым краем","София стоит рядом со светлым диваном"]),
  "homeliving-sofia-blue": Object.freeze(["home-blue-lounge","Голубая рубашка, белый топ и тёмно-синие шорты со светлой отделкой","София сидит у лампы"]),
});
export const sofiaLivingLook = key=>Object.hasOwn(sofiaLivingLooks,key)?sofiaLivingLooks[key]:null;

// Stable across reloads/polling and independent of real/game clocks.
export function chooseSofiaLivingComposition(storyId, keys) {
  if(typeof storyId!=="string"||!storyId||keys.length!==3)return null;
  let hash=2166136261;
  for(const char of storyId)hash=Math.imul(hash^char.charCodeAt(0),16777619);
  const slot=(hash>>>0)%16;
  return slot>=6?null:keys[slot<4?slot%2:2];
}
