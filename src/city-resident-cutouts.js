import { inspectCityImage } from "./city-image-storage.js";

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function readCityResidentCutout(db,worldId,characterId){
  if(!uuid.test(String(worldId||""))||!uuid.test(String(characterId||"")))return null;
  try{
    const rows=await db("city_resident_cutouts",{
      world_id:"eq."+worldId,character_id:"eq."+characterId,
      select:"world_id,character_id,data_base64",limit:"1",
    });
    const row=rows?.length===1?rows[0]:null;
    const encoded=row?.data_base64;
    if(row?.world_id!==worldId||row?.character_id!==characterId||typeof encoded!=="string"||
       encoded.length>262144||!/^[a-zA-Z0-9+/]+={0,2}$/.test(encoded))return null;
    const bytes=Buffer.from(encoded,"base64"), type=inspectCityImage(bytes);
    if(type.contentType!=="image/webp"||bytes.toString("ascii",12,16)!=="VP8X"||(bytes[20]&0x10)===0)return null;
    return {bytes,contentType:type.contentType};
  }catch{return null;}
}
