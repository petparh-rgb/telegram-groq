import {getCityLocation,isSharedHomeLocation,cityPlaceDisplayName,cityPlaceIdentity} from "./city-navigation.js";
import {resolveCityStoryStage} from "./city-story-stage.js";
import {readDialoguePlace} from "./shared-home-presence.js";
import {groundCurrentPlace} from "./city-dialogue-location.js";

const homeTitle="Разговор дома — София";
const simpleArrival=/^(?:ну[ ,]+|так[ ,]+|да[ ,]+)?(?:мы (?:уже )?дома|мы же (?:уже )?дома|мы (?:уже )?приехали домой|мы (?:уже )?вернулись домой)[.!…\s]*$/iu;

// A live place is only shown inside a City-origin scene, never attached to a
// custom story or inferred from a character's schedule or previous dialogue.
export function verifiedCityDialoguePlace({story,worldId,chatId,activeId,locationId}={}){
 if(!story||!worldId||!chatId||String(story.world_id)!==String(worldId)||
    String(story.chat_id)!==String(chatId)||String(story.id)!==String(activeId))return null;
 const opening=resolveCityStoryStage(story,locationId);
 if(!opening)return null;
 const here=getCityLocation(locationId);
 if(!here)return null;
 const atHome=story.title===homeTitle&&opening.parent==="home"&&isSharedHomeLocation(here.id);
 if(atHome)return {id:here.id,name:here.name,atHome:true,
   sharedHomeConfirmed:/Они находятся дома одновременно\.|Обычный разговор дома в одной комнате\./u.test(story.scene)};
 if(!/^Встреча(?: в городе)? — /u.test(story.title)||opening.id!==here.id)return null;
 return {id:here.id,name:here.name,atHome:false,sharedHomeConfirmed:false};
}

export function formatVerifiedCityDialoguePlace(place){
 if(!place)return "";
 const identity=cityPlaceIdentity(place.id);
 return [
  "ПОДТВЕРЖДЕНО ИГРОЙ ДЛЯ ТЕКУЩЕГО ХОДА: "+(place.atHome&&place.id==="home"?"Макс находится дома. Конкретная комната не подтверждена.":"Текущее место Макса: «"+(cityPlaceDisplayName(place.id)||place.name)+"»."),
  ...(identity?["ID места: "+identity.locationId+(identity.parentLocationId?"; ID здания или территории: "+identity.parentLocationId:"")+". Служебные ID не показывай в реплике."]:[]),
  ...(place.atHome&&place.sharedHomeConfirmed?["София и Макс уже дома. Не начинай ход в салоне машины и не разыгрывай повторный приезд. Не утверждай, что они в одной комнате, если этого не подтверждают события текущей сцены."]:[]),
  "Это состояние важнее старого описания сцены, догадок в прошлых репликах и воспоминаний из звонков. Прежняя локация может быть только воспоминанием или планом, не местом действия сейчас. Не меняй место и не приписывай Максу переходов.",
 ].join(" ");
}

// A City stage establishes the player's location. A resident must also
// have their own live observation in the very same public room.
export function verifiedCityCast({place,world,characters,realMs,presence}){
 const places=new Map(), here=[], rows=[];
 for(const character of (place?characters.slice(0,20):[])){
  const at=presence(character);
  if(at?.presenceSource!=="observed"||String(at.characterId)!==String(character.id))continue;
  const point=readDialoguePlace(world,character,realMs);
  if(point?.kind!=="public"||point.id!==at.locationId)continue;
  const name=String(character.name||"Участник").replace(/[\r\n\[\]]/gu," ").slice(0,55);
  rows.push(name+": "+cityPlaceDisplayName(point.id)+" (ID: "+point.id+")");
  if(!place.atHome&&point.id===place.id){
   places.set(String(character.id),point);
   here.push(name);
  }
 }
 return {
  position:here.length?" В этом же месте сейчас также подтверждены участники встречи ("+here.join(", ")+"). Учитывай их текущее место в репликах.":"",
  observations:rows.length?"Последние подтверждённые публичные отметки жителей, не доказательство присутствия в этой сцене. Не выдавай ID и не угадывай закрытую комнату:\n"+rows.join("\n"):"",
  ground:(id,text)=>places.has(String(id))?groundCurrentPlace(text,places.get(String(id))):text,
 };
}

export function replyToConfirmedHomeCorrection(place,car,text){
 if(!place?.atHome||!place.sharedHomeConfirmed||!simpleArrival.test(String(text||"").trim()))return null;
 return car
   ?"Точно, мы же дома. Спасибо тебе за машину, Макс. Завтра хочу сама сесть за руль. Хочешь, прокачу?"
   :"Точно, мы уже дома. Я не туда свернула мыслью. Давай останемся здесь.";
}
