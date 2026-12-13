import {sofiaLivingLook} from "./city-sofia-living-looks.js";
import {citySofiaId,citySofiaWardrobe,citySofiaGymLacesLook} from "./city-sofia-wardrobe.js";
import {bedroomStoryCompositions} from "./city-story-compositions.js";
import {getCityLocation} from "./city-navigation.js";

const keyToDescription=new Map(citySofiaWardrobe.map(([id,label])=>["wardrobe-"+id,label]));
const bedroom="Белый домашний трикотажный комплект: топ с длинными рукавами и брюки";
const currentQuestion=/^(?:(?:софия|зай|милая|принцесса)[, ]+)?(?:(?:в (?:чем|чём)|во что) (?:ты )?(?:сейчас )?одет[аы]|(?:в (?:чем|чём)|во что) ты сейчас|что (?:на тебе|ты надела)(?: сейчас)?|(?:какой|что за) (?:на тебе )?наряд(?: у тебя| на тебе)?)[?!.… ]*$/iu;
const normalize=str=>String(str||"").normalize("NFC").trim();

export function defaultSofiaOutfit(location){
 if(!location?.id)return null;
 if(location.id==="homeliving")return "wardrobe-v3-home-window-satin";
 if(location.id==="homehall")return "wardrobe-v3-home-door-cardigan";
 const district=location.parent||location.id;
 if(district==="home")return "wardrobe-v2-home-knit-reading";
 if(["gym","reception","gymlounge"].includes(district))return "wardrobe-v2-sport-black";
 if(district==="nightclub"||district==="stripclub"||location.id.startsWith("club"))return "wardrobe-v2-evening-plum";
 if(district==="restaurant")return "wardrobe-v2-evening-champagne";
 if(["waterfront","beach"].includes(district))return "wardrobe-v2-summer-linen";
 if(["office","bank","cityhall"].includes(district))return "wardrobe-v2-work-emerald";
 return "wardrobe-v2-everyday-milk-cardigan";
}

export function parseCitySofiaOutfitView(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).length!==2||
    typeof raw.locationId!=="string"||!getCityLocation(raw.locationId)||typeof raw.key!=="string")return null;
 const key=raw.key;
 if(!keyToDescription.has(key)&&key!=="not-visible"&&key!==citySofiaGymLacesLook&&!Object.hasOwn(bedroomStoryCompositions,key)&&!sofiaLivingLook(key))return null;
 return {locationId:raw.locationId,key};
}

const sameCast=(expected,cast)=>expected.length===cast.size&&expected.every(id=>cast.has(id));
// Render reports are hints only. Validate room/cast, and look up only real
// wardrobe/composition keys already scoped to this world, never user prose.
export async function resolveCitySofiaSceneOutfit({location,view,participantIds=[],hasLook,hasComposition}={}){
 if(!location?.id)return null;
 const cast=new Set(participantIds.map(String));
 if(!cast.has(citySofiaId))return null;
 const composition=location.id==="homebedroom"?
   Object.keys(bedroomStoryCompositions).find(key=>sameCast(bedroomStoryCompositions[key],cast)):null;
 const requested=parseCitySofiaOutfitView(view);
 if(requested?.locationId===location.id){
   if(requested.key==="not-visible")return null;
   if(composition&&Object.hasOwn(bedroomStoryCompositions,requested.key)&&
      sameCast(bedroomStoryCompositions[requested.key],cast)&&await hasComposition?.(requested.key))return bedroom;
   const look=requested.key;
   const living=sofiaLivingLook(look);
   if(living&&location.id==="homeliving"&&cast.size===1&&await hasComposition?.(look))return living[1];
   if(look===citySofiaGymLacesLook){
     if(location.id==="gym"&&await hasLook?.(look))return keyToDescription.get("wardrobe-v2-sport-black");
   }else if(keyToDescription.has(look)&&await hasLook?.(look))return keyToDescription.get(look);
 }
 if(composition&&await hasComposition?.(composition))return bedroom;
 const look=defaultSofiaOutfit(location);
 return look&&await hasLook?.(look)?keyToDescription.get(look):null;
}

export function formatSofiaSceneOutfit(label){
 return label?"ПОДТВЕРЖДЁННАЯ ОДЕЖДА СОФИИ В ЭТОЙ СЦЕНЕ: "+label+
   ". Говори о наряде, который сейчас на тебе, не подменяй его платьем, халатом или одеждой из другой сцены. "+
   "Если Макс комментирует твой наряд, отзовись естественно и не приписывай ему действий. Не описывай переодевание как уже произошедшее без подтверждения.":
   "В этой сцене конкретный наряд Софии не подтверждён. Не выдумывай цвет, вид или детали одежды.";
}

export function replyToSofiaOutfitQuestion(label,question){
 if(!label||!currentQuestion.test(normalize(question)))return null;
 if(label===bedroom)return "На мне белый трикотажный топ с длинными рукавами и брюки в тон. Мне в них дома уютно.";
 return "На мне "+label[0].toLocaleLowerCase("ru-RU")+label.slice(1)+".";
}
