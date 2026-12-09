import {inspectCityImage} from "./city-image-storage.js";

export const seatedSofiaBedroom = "homebedroom-sofia-seated";

export async function readCityStoryComposition(db,worldId){
  try{
    const rows=await db("city_story_compositions",{world_id:"eq."+worldId,
      composition_key:"eq."+seatedSofiaBedroom,select:"world_id,composition_key,data_base64",limit:"2"});
    const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
    if(row?.world_id!==worldId||row.composition_key!==seatedSofiaBedroom)return null;
    const encoded=row.data_base64;
    if(typeof encoded!=="string"||encoded.length<32||encoded.length>650000||encoded.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return null;
    const bytes=Buffer.from(encoded,"base64"),{contentType}=inspectCityImage(bytes);
    return {bytes,contentType,composition:seatedSofiaBedroom};
  }catch{return null;}
}
