import {citySofiaId} from "./city-sofia-wardrobe.js";
import {inspectCityImage} from "./city-image-storage.js";

export const seatedSofiaBedroom = "homebedroom-sofia-seated";

export const sofiaArtemBedroom = "homebedroom-sofia-artem";
export const sofiaArtemVladBedroom = "homebedroom-sofia-artem-vlad";
export const cityVladId = "a06945e9-f483-4c2b-afdc-de9aff345243";
export const cityArtemId = "0129819b-5b1b-4509-bca6-8b4fc08f99ca";
export const bedroomStoryCompositions = Object.freeze({
  [seatedSofiaBedroom]: Object.freeze([citySofiaId]),
  [sofiaArtemBedroom]: Object.freeze([citySofiaId,cityArtemId]),
  [sofiaArtemVladBedroom]: Object.freeze([citySofiaId,cityArtemId,cityVladId]),
});

export async function readCityStoryComposition(db,worldId,composition=seatedSofiaBedroom){
  if(!Object.hasOwn(bedroomStoryCompositions,composition))return null;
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
