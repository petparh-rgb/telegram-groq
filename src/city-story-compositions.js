import {sofiaLivingLook,sofiaLivingRoom} from "./city-sofia-living-looks.js";
import {isShowerAngle,showerRoom} from "./city-shower-scene.js";
import {citySofiaId} from "./city-sofia-wardrobe.js";
import {inspectCityImage} from "./city-image-storage.js";
import {readFileSync} from "node:fs";
import {cityVictoriaHouseholdWorldId} from "./city-victoria-household.js";

export const sofiaDmitryBedroom = "homebedroom-sofia-dmitry-seated";
export const sofiaVictoriaFamilyBedroom = "homebedroom-sofia-victoria-family";
export const cityDmitryId = "f57c3695-86e0-4b86-aedc-1c8eb3152694";
export const seatedSofiaBedroom = "homebedroom-sofia-seated";

export const sofiaArtemBedroom = "homebedroom-sofia-artem";
export const sofiaArtemKissBedroom = "homebedroom-sofia-artem-kiss";
export const sofiaArtemLeanBedroom = "homebedroom-sofia-artem-bed-lean";
export const sofiaArtemKneelBedroom = "homebedroom-sofia-artem-kneel";
export const sofiaArtemBedEdgeBedroom = "homebedroom-sofia-artem-bed-edge";
export const sofiaArtemWindowKissBedroom = "homebedroom-sofia-artem-window-kiss";
export const sofiaOnArtemChestBedroom = "homebedroom-sofia-artem-sofia-rests";
export const artemOnSofiaChestBedroom = "homebedroom-sofia-artem-artem-rests";
export const bedroomActionCompositions=Object.freeze({
 [sofiaArtemBedEdgeBedroom]:"София и Артём касаются лбами на краю кровати",
 [sofiaArtemWindowKissBedroom]:"София и Артём целуются у окна",
 [sofiaOnArtemChestBedroom]:"София положила голову на грудь Артёма",
 [artemOnSofiaChestBedroom]:"Артём положил голову на грудь Софии",
 [sofiaArtemKissBedroom]:"София и Артём обнимаются и целуются",
 [sofiaArtemLeanBedroom]:"Артём наклоняется к Софии у кровати",
 [sofiaArtemKneelBedroom]:"София опустилась на колени перед Артёмом",
});
export const sofiaArtemVladBedroom = "homebedroom-sofia-artem-vlad";
export const sofiaDildoKneelBedroom = "homebedroom-sofia-dildo-kneel";
export const sofiaDildoSitBedroom = "homebedroom-sofia-dildo-sit";
export const cityVladId = "a06945e9-f483-4c2b-afdc-de9aff345243";
export const cityArtemId = "0129819b-5b1b-4509-bca6-8b4fc08f99ca";
export const bedroomStoryCompositions = Object.freeze({
  [sofiaDmitryBedroom]: Object.freeze([citySofiaId,cityDmitryId]),
  [sofiaVictoriaFamilyBedroom]: Object.freeze([citySofiaId,"5a373c5e-a9c2-4b4c-88ba-1276f7cc947e"]),
  [seatedSofiaBedroom]: Object.freeze([citySofiaId]),
  "homebedroom-victoria-lace": Object.freeze(["5a373c5e-a9c2-4b4c-88ba-1276f7cc947e"]),
  [sofiaArtemBedroom]: Object.freeze([citySofiaId,cityArtemId]),
  ...Object.fromEntries(Object.keys(bedroomActionCompositions).map(key=>[key,Object.freeze([citySofiaId,cityArtemId])])),
  [sofiaArtemVladBedroom]: Object.freeze([citySofiaId,cityArtemId,cityVladId]),
  [sofiaDildoKneelBedroom]: Object.freeze([citySofiaId]),
  [sofiaDildoSitBedroom]: Object.freeze([citySofiaId]),
});

export function cityCompositionRoom(key) {
  return isShowerAngle(key)?showerRoom:sofiaLivingLook(key)?sofiaLivingRoom:
    typeof key==="string"&&Object.hasOwn(bedroomStoryCompositions,key)?"homebedroom":null;
}
export function cityCompositionCast(key){
  return isShowerAngle(key)||sofiaLivingLook(key)?[citySofiaId]:cityCompositionRoom(key)?bedroomStoryCompositions[key]:null;
}

export async function readCityStoryComposition(db,worldId,composition=seatedSofiaBedroom){
  if(!cityCompositionRoom(composition))return null;
  if(composition===sofiaVictoriaFamilyBedroom){
    if(worldId!==cityVictoriaHouseholdWorldId)return null;
    try{
      const bytes=readFileSync(new URL("../data/city-family-art/sofia-victoria-bedroom.webp",import.meta.url));
      const {contentType}=inspectCityImage(bytes);
      return contentType==="image/webp"&&bytes.length<=487500?{bytes,contentType,composition}:null;
    }catch{return null;}
  }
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
