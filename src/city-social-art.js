import {inspectCityImage} from "./city-image-storage.js";

const scenes=Object.freeze({
 "cafe-window":false, "restaurant-evening":false, "home-window":false,
 "home-vanity":true, "night-window":true, "restaurant-night":true,
});
export const isCitySocialScene=(key,mature)=>typeof key==="string"&&Object.hasOwn(scenes,key)&&scenes[key]===(mature===true);

export async function readCitySocialArt(db,worldId,scene,mature){
 if(typeof worldId!=="string"||!worldId||!isCitySocialScene(scene,mature))return null;
 const rows=await db("city_social_art",{world_id:"eq."+worldId,scene_key:"eq."+scene,select:"world_id,scene_key,data_base64",limit:"2"});
 if(!Array.isArray(rows)||rows.length!==1||rows[0].world_id!==worldId||rows[0].scene_key!==scene)return null;
 const value=rows[0].data_base64;
 if(typeof value!=="string"||value.length>270000||!value.length||value.length%4||!/^[a-zA-Z0-9+/]+={0,2}$/u.test(value))return null;
 const bytes=Buffer.from(value,"base64"),info=inspectCityImage(bytes);
 return info.contentType==="image/webp"?{bytes,contentType:info.contentType}:null;
}
