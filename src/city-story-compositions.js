import {isShowerAngle,showerRoom} from "./city-shower-scene.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";
import {inspectCityImage} from "./city-image-storage.js";

export const seatedSofiaBedroom = "homebedroom-sofia-seated";

export const soloBedroomOutfits=Object.freeze({
 [seatedSofiaBedroom]:Object.freeze({title:"Белый трикотаж",key:"wardrobe-v2-home-knit-reading",label:"Белый домашний трикотажный комплект: топ с длинными рукавами и брюки"}),
 "homebedroom-sofia-cherry":Object.freeze({title:"Вишнёвый атлас",key:"wardrobe-v2-home-satin-cherry",label:"Вишнёвый сатиновый топ и шорты в тон"}),
 "homebedroom-sofia-plaid":Object.freeze({title:"Клетчатая пижама",key:"wardrobe-v2-home-plaid",label:"Тёмно-синяя клетчатая рубашка, светлый топ и тёмные шорты"}),
 "homebedroom-sofia-black":Object.freeze({title:"Чёрная атласная пижама",key:"wardrobe-v2-home-satin-pajamas",label:"Чёрная атласная пижама: рубашка со светлым кантом и длинные брюки"}),
});

export const sofiaArtemBedroom = "homebedroom-sofia-artem";
export const sofiaArtemVladBedroom = "homebedroom-sofia-artem-vlad";
export const cityVladId = "a06945e9-f483-4c2b-afdc-de9aff345243";
export const cityArtemId = "0129819b-5b1b-4509-bca6-8b4fc08f99ca";
export const bedroomStoryCompositions = Object.freeze({
  ...Object.fromEntries(Object.keys(soloBedroomOutfits).map(key=>[key,Object.freeze([citySofiaId])])),
  [sofiaArtemBedroom]: Object.freeze([citySofiaId,cityArtemId]),
  [sofiaArtemVladBedroom]: Object.freeze([citySofiaId,cityArtemId,cityVladId]),
});

export function cityCompositionRoom(key) {
  return isShowerAngle(key)?showerRoom:
    typeof key==="string"&&Object.hasOwn(bedroomStoryCompositions,key)?"homebedroom":null;
}
export function cityCompositionCast(key){
  return isShowerAngle(key)?[citySofiaId]:cityCompositionRoom(key)?bedroomStoryCompositions[key]:null;
}

export async function readCityStoryComposition(db,worldId,composition=seatedSofiaBedroom){
  if(!cityCompositionRoom(composition))return null;
  try{
    const rows=await db("city_story_compositions",{world_id:"eq."+worldId,
      composition_key:"eq."+composition,select:"world_id,composition_key,data_base64",limit:"2"});
    const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
    if(row?.world_id!==worldId||row.composition_key!==composition)return null;
    const encoded=row.data_base64;
    if(typeof encoded!=="string"||encoded.length<32||encoded.length>650000||encoded.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return null;
    const bytes=Buffer.from(encoded,"base64"),{contentType}=inspectCityImage(bytes);
    return {bytes,contentType,composition};
  }catch{return null;}
}
