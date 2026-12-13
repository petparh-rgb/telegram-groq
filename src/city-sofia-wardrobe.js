import { inspectCityImage } from "./city-image-storage.js";

export const citySofiaId = "a68131a1-65b5-4fcc-a948-6ac7bc136c70";
const legacyWardrobe = Object.freeze([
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

// The v2 assets can be staged privately before this menu is deployed.
export const citySofiaWardrobe = Object.freeze([
  ["v2-home-ties", "Домашний комплект с перекрёстными завязками", "Дом"],
  ["v3-home-window-satin", "Светлая атласная блузка, чёрные брюки и туфли", "Дом"],
  ["v3-home-door-cardigan", "Бежевый кардиган, кремовый топ, чёрные шорты и тапочки", "Дом"],
  ["v2-home-knit-reading", "Белый трикотаж для чтения", "Дом"],
  ["v2-home-plaid", "Клетчатая рубашка, белый топ и шорты", "Дом"],
  ["v2-home-satin-cherry", "Вишнёвый сатиновый топ и шорты", "Дом"],
  ["v2-home-satin-black-lace", "Чёрный атласный топ и шорты с цветочным кружевом", "Дом"],
  ["v2-everyday-milk-cardigan", "Молочный кардиган", "Город"],
  ["v2-everyday-grey-terrace", "Серый трикотажный комплект", "Город"],
  ["v2-everyday-terracotta", "Терракотовый корсет и кожаная куртка", "Город"],
  ["v2-everyday-denim", "Джинсовые шорты с топом", "Город"],
  ["v2-everyday-zip", "Серо-оливковый топ на молнии и чёрные шорты", "Город"],
  ["v2-work-black-blazer", "Чёрный жакет с глубокими лацканами", "Работа"],
  ["v2-work-emerald", "Изумрудный структурный верх и классические брюки", "Работа"],
  ["v2-sport-black", "Чёрный топ со сборкой и легинсы", "Спорт"],
  ["v2-evening-jazz", "Длинное чёрное платье с золотой застёжкой", "Вечер"],
  ["v2-evening-mesh", "Чёрное платье с боковой сеткой", "Вечер"],
  ["v2-evening-red-mini", "Алое асимметричное мини", "Вечер"],
  ["v2-evening-white-mini", "Белое мини на пуговицах", "Вечер"],
  ["v2-evening-brown-boots", "Шоколадное мини и высокие сапоги", "Вечер"],
  ["v2-evening-lace", "Белый корсет с кружевными брюками", "Вечер"],
  ["v2-evening-cobalt", "Кобальтовое платье с открытой спиной", "Вечер"],
  ["v2-evening-plum", "Сливовое платье с ремнём и ботильоны", "Вечер"],
  ["v2-evening-champagne", "Атласное платье цвета шампань", "Вечер"],
  ["v2-summer-floral", "Летнее платье в цветок", "Лето"],
  ["v2-summer-linen", "Льняной комплект для набережной", "Лето"],
  ["v2-summer-raspberry", "Малиновый сарафан", "Лето"],
].map(x=>Object.freeze(x)));
export const citySofiaPoseLooks = Object.freeze(["wardrobe-signature-black-turn","wardrobe-signature-black-profile","wardrobe-signature-black-back"]);
export const citySofiaGymLacesLook = "wardrobe-v2-sport-black-tie-laces";
export const isCitySofiaWardrobeLook = look => look===citySofiaGymLacesLook || citySofiaPoseLooks.includes(look) || citySofiaWardrobe.some(([id])=>"wardrobe-"+id===look) || legacyWardrobe.some(([id])=>"wardrobe-"+id===look);

const descriptions=new Map([...legacyWardrobe,...citySofiaWardrobe].map(([id,label])=>["wardrobe-"+id,label]));
export function citySofiaOutfitDescription(key){
  if(key===citySofiaGymLacesLook)return descriptions.get("wardrobe-v2-sport-black");
  if(citySofiaPoseLooks.includes(key))return descriptions.get("wardrobe-signature-black");
  return descriptions.get(key)||null;
}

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
