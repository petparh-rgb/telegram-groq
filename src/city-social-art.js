import {isSofiaPhotoWardrobeScene,sofiaPhotoCopy,sofiaLocationPhotoFile} from "./city-sofia-photo-posts.js";
import {readFile} from "node:fs/promises";
import {extraSofiaSocialCopy,extraSofiaSocialKeys} from "./city-social-copy.js";
import {inspectCityImage} from "./city-image-storage.js";

const giftStorySceneKeys=Object.freeze([
 "gift-car-compact","gift-car-business","gift-car-luxury","vacation-coast",
 "gift-flowers-order","gift-perfume-set","gift-photo-album",
]);
const scenes=Object.freeze({
 ...Object.fromEntries(giftStorySceneKeys.map(key=>[key,false])),

 "cafe-window":false, "restaurant-evening":false, "home-window":false,
 "home-vanity":true, "night-window":true, "restaurant-night":true,
 "gym":true, "home-bed":true,
});
export const isCitySocialScene=(key,mature)=>typeof key==="string"&&
 (Object.hasOwn(scenes,key)?scenes[key]:extraSofiaSocialCopy(key)?.mature??sofiaPhotoCopy(key)?.mature)===(mature===true);

export async function readCitySocialExtraPublications(db,worldId,mature){
 if(typeof worldId!=="string"||!worldId)return [];
 const keys=extraSofiaSocialKeys.filter(key=>isCitySocialScene(key,mature));
 const rows=await db("city_social_art",{world_id:"eq."+worldId,scene_key:"in.("+keys.join(",")+")",
   published_at_city:"not.is.null",select:"world_id,scene_key,published_at_city",limit:String(keys.length+1)});
 if(!Array.isArray(rows)||rows.length>keys.length)return [];
 return rows.filter(r=>r.world_id===worldId&&keys.includes(r.scene_key)&&typeof r.published_at_city==="string")
  .map(r=>({scene:r.scene_key,at:Date.parse(r.published_at_city)}))
  .filter(r=>Number.isSafeInteger(r.at)&&r.at>=0);
}

export async function readCitySocialArt(db,worldId,scene,mature){
 if(typeof worldId!=="string"||!worldId||!isCitySocialScene(scene,mature))return null;
 const file=sofiaLocationPhotoFile(scene);
 if(file){
  const bytes=await readFile(file).catch(()=>null);
  return bytes&&bytes.length<=200000&&inspectCityImage(bytes).contentType==="image/webp"?{bytes,contentType:"image/webp"}:null;
 }
 if(isSofiaPhotoWardrobeScene(scene))return null;
 const rows=await db("city_social_art",{world_id:"eq."+worldId,scene_key:"eq."+scene,select:"world_id,scene_key,data_base64",limit:"2"});
 if(!Array.isArray(rows)||rows.length!==1||rows[0].world_id!==worldId||rows[0].scene_key!==scene)return null;
 const value=rows[0].data_base64;
 if(typeof value!=="string"||value.length>270000||!value.length||value.length%4||!/^[a-zA-Z0-9+/]+={0,2}$/u.test(value))return null;
 const bytes=Buffer.from(value,"base64"),info=inspectCityImage(bytes);
 return info.contentType==="image/webp"?{bytes,contentType:info.contentType}:null;
}
