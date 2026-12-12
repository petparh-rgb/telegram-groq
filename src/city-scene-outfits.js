import {sofiaLivingLook} from "./city-sofia-living-looks.js";
import {isShowerAngle,postShowerLabel,postShowerOutfitKey} from "./city-shower-scene.js";
import {getCityLocation} from "./city-navigation.js";
import {citySofiaId,citySofiaOutfitDescription} from "./city-sofia-wardrobe.js";
import {cityCompositionRoom,cityCompositionCast,cityArtemId,sofiaArtemBedroom,sofiaArtemVladBedroom,bedroomActionCompositions} from "./city-story-compositions.js";
import {cityCharacterCutout,hasCityCharacterCutout,isCityFriendLook} from "./city-character-cutouts.js";
import {resolveCitySofiaSceneOutfit,replyToSofiaOutfitQuestion} from "./city-sofia-outfit-context.js";

const known = Object.freeze({
  "alina-cafe": "Кремовая блузка, бордовая юбка и тёмные колготки",
  "alina-gym": "Бордовый спортивный топ и серо-бежевые легинсы",
  "alina-evening": "Бордовое атласное платье",
  "victoria-city": "Светлый брючный костюм и белый топ",
  "victoria-gym": "Шоколадный спортивный топ и легинсы в тон",
  "victoria-evening": "Длинное тёмно-синее платье на одно плечо",
});
const bundled = Object.freeze({
  [citySofiaId]: "Бежевый кардиган и голубые джинсы",
  "0129819b-5b1b-4509-bca6-8b4fc08f99ca": "Чёрный джемпер и тёмно-серые брюки",
  "a06945e9-f483-4c2b-afdc-de9aff345243": "Чёрная рубашка и чёрные брюки",
  "7e04ae83-60ac-4260-9d50-799602c05762": "Тёмная куртка, светлая футболка и джинсы",
  "b8b7189f-29d0-4f06-8a43-d91912128f5f": "Чёрная футболка, чёрные спортивные шорты и белые кроссовки",
  "5cd10d42-9b81-401b-91f1-ac6c96bdaf64": known["alina-cafe"],
  "5a373c5e-a9c2-4b4c-88ba-1276f7cc947e": known["victoria-city"],
});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const keyToken=/^[a-z0-9-]{1,80}$/u;
const maxOutfits=20;

// An ID belongs to one character. A pose is not a new outfit.
export function citySceneOutfitId(characterId,key) {
  const aliases={"wardrobe-v2-sport-black-tie-laces":"wardrobe-v2-sport-black",
    "wardrobe-signature-black-turn":"wardrobe-signature-black",
    "wardrobe-signature-black-profile":"wardrobe-signature-black",
    "wardrobe-signature-black-back":"wardrobe-signature-black"};
  return characterId+":"+(characterId===citySofiaId&&Object.hasOwn(aliases,key)?aliases[key]:key);
}

export function parseCitySceneOutfitView(raw){
  if(!raw||typeof raw!=="object"||Object.keys(raw).length!==3||
     typeof raw.locationId!=="string"||!getCityLocation(raw.locationId)||
     !(raw.composition===null||cityCompositionRoom(raw.composition))||
     !Array.isArray(raw.people)||raw.people.length>maxOutfits)return null;
  const seen=new Set();
  for(const entry of raw.people){
    if(!Array.isArray(entry)||entry.length!==2||typeof entry[0]!=="string"||!uuid.test(entry[0])||
       typeof entry[1]!=="string"||!keyToken.test(entry[1])||seen.has(entry[0]))return null;
    seen.add(entry[0]);
  }
  if(raw.composition&&raw.people.length)return null;
  return {locationId:raw.locationId,composition:raw.composition,people:raw.people};
}

// Browser reports which images decoded; the server controls identity, room,
// cast, known asset keys, and all descriptions. Never insert client prose.
export async function resolveCitySceneOutfits({location,view,characters=[],hasLook,hasComposition,readDefault}={}){
  const report=parseCitySceneOutfitView(view);
  if(!report||location?.id!==report.locationId)return null;
  const cast=new Map(characters.map(c=>[String(c.id),c]));
  const keys=new Map(report.people);
  if([...keys.keys()].some(id=>!cast.has(id)))return null;
  if(report.composition){
    const expected=cityCompositionCast(report.composition);
    if(location.id!==cityCompositionRoom(report.composition)||expected.length!==cast.size||
       !expected.every(id=>cast.has(id))||!await hasComposition?.(report.composition))return null;
    for(const id of expected)keys.set(id,report.composition);
  }
  const facts=await Promise.all([...cast].slice(0,maxOutfits).map(async ([id,c])=>{
    const key=keys.get(id);
    let label=null, assetConfirmed=false, canonicalKey=key;
    if(report.composition){
      assetConfirmed=true;
      if(id===citySofiaId&&isShowerAngle(key)){
        canonicalKey=postShowerOutfitKey;
        label=postShowerLabel;
      }else if(id===citySofiaId&&sofiaLivingLook(key)){
        [canonicalKey,label]=sofiaLivingLook(key);
      }else if(id===citySofiaId){
        canonicalKey="wardrobe-v2-home-knit-reading";
        label=await resolveCitySofiaSceneOutfit({location,
          view:{locationId:location.id,key},participantIds:[...cast.keys()],hasComposition:()=>true});
      }else if((key===sofiaArtemBedroom||Object.hasOwn(bedroomActionCompositions,key))&&id===cityArtemId){
        canonicalKey="default";
        label=bundled[id];
      }else if(key===sofiaArtemVladBedroom){
        canonicalKey="bedroom-black-shorts";
        label="Чёрные домашние шорты, без верхней одежды";
      }
    }else if(key==="default"){
      assetConfirmed=hasCityCharacterCutout(id)||Boolean(await readDefault?.(id));
      if(assetConfirmed&&hasCityCharacterCutout(id))label=bundled[id]||null;
    }else if(id===citySofiaId&&key&&citySofiaOutfitDescription(key)){
      assetConfirmed=(key!=="wardrobe-v2-sport-black-tie-laces"||location.id==="gym")&&Boolean(await hasLook?.(key));
      if(assetConfirmed)label=citySofiaOutfitDescription(key);
    }else if(key&&Object.hasOwn(known,key)&&isCityFriendLook(id,key)&&cityCharacterCutout(id,key)){
      assetConfirmed=true;
      label=known[key];
    }
    const name=String(c.name||"Участник сцены").replace(/[\r\n\[\]]/gu," ").slice(0,55);
    return {characterId:id,name,outfitId:assetConfirmed?citySceneOutfitId(id,canonicalKey):null,label};
  }));
  return facts;
}

export function formatCitySceneOutfits(facts,observerId){
  if(!facts?.length)return "";
  const visible=facts.map(f=>(f.characterId===String(observerId)?"Ты":f.name)+": "+
    (f.label?(f.outfitId?"["+f.outfitId+"] ":"")+f.label:"одежда не подтверждена"));
  return ["ОДЕЖДА В ТЕКУЩЕМ КАДРЕ (важнее старых описаний):",...visible,
    "Не называй служебные ID. Не додумывай неизвестную одежду и не утверждай, что кто-то переоделся без подтверждения."].join("\n");
}

export function replyToCitySceneOutfitQuestion(facts,observerId,question){
  const own=facts?.find(f=>f.characterId===String(observerId));
  return replyToSofiaOutfitQuestion(own?.label,question);
}
