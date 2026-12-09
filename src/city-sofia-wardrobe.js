import { inspectCityImage } from "./city-image-storage.js";

export const citySofiaId = "a68131a1-65b5-4fcc-a948-6ac7bc136c70";
export const citySofiaWardrobe = Object.freeze([
  ["signature-black","Первое чёрное платье"],
  ["ruby-asymmetric","Алый атлас"],
  ["cobalt-open-back","Кобальтовое платье"],
  ["velvet-black","Чёрный бархат"],
  ["oxblood-leather","Вишнёвая кожа"],
  ["champagne-satin","Шампань"],
  ["emerald-tailored","Тёмный изумруд"],
  ["emerald-dinner","Изумрудный вечер"],
  ["plum-club","Сливовый вечер"],
  ["denim-shorts","Джинсовые шорты"],
  ["linen-wrap","Лён у моря"],
  ["raspberry-sundress","Малиновый сарафан"],
].map(x=>Object.freeze(x)));
export const citySofiaPoseLooks = Object.freeze(["wardrobe-signature-black-turn","wardrobe-signature-black-profile","wardrobe-signature-black-back"]);
export const isCitySofiaWardrobeLook = look => citySofiaPoseLooks.includes(look) || citySofiaWardrobe.some(([id])=>"wardrobe-"+id===look);

export async function readCitySofiaWardrobe(db, worldId, look) {
  if(typeof worldId!=="string"||!worldId||!isCitySofiaWardrobeLook(look)) return null;
  try {
    const rows=await db("city_sofia_wardrobe", {world_id:"eq."+worldId,look:"eq."+look,select:"data_base64",limit:"1"});
    const encoded=rows?.length===1?rows[0].data_base64:null;
    if(typeof encoded!=="string"||encoded.length>262144||!/^[a-zA-Z0-9+/]+={0,2}$/.test(encoded)) return null;
    const bytes=Buffer.from(encoded,"base64"), type=inspectCityImage(bytes);
    if(type.contentType!=="image/webp"||bytes.toString("ascii",12,16)!=="VP8X"||(bytes[20]&0x10)===0) return null;
    return {bytes,contentType:type.contentType};
  } catch { return null; }
}
