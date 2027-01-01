import {isVictoriaHouseholdResident} from "./city-victoria-household.js";
import {projectQuietPresenceActivity} from "./city-quiet-presence.js";
import { getCityLocation, isSharedHomeLocation, isStripClubArea, isStripClubOpen } from "./city-navigation.js";
import { getCityVisitors } from "./city-routines.js";
import { presenceMatchesMeeting } from "./city-presence.js";
import { cityAllowsLocalConversationInitiative } from "./city-initiative.js";
import { readConfirmedPrivatePosition } from "./city-private-position.js";

const SOFIA_HOME_TITLE = "Разговор дома — София";
const VICTORIA_HOME_TITLE = "Разговор дома — Виктория";
const VICTORIA_HOME_CONFIRMED = "Виктория дома, но её присутствие в этой комнате не подтверждено.";
const VICTORIA_HOME_SCHEDULED = "По распорядку Виктория может быть дома; её точная позиция не подтверждена.";
const SOFIA_HOME_OPENING = "Локация: общий дом Макса и Софии. ";
const SOFIA_HOME_CONFIRMED = "Они находятся дома одновременно.";
const SOFIA_HOME_SCHEDULED = "По распорядку София может быть дома. Её точная позиция не подтверждена.";

export function cityMeetingSceneForDisplay(title, scene) {
  if (typeof scene !== "string" || typeof title !== "string") return scene;
  if (title === VICTORIA_HOME_TITLE) {
    const roomInvite=/^Локация: ([^.]+)\. Макс хочет позвать Викторию для обычного разговора\. /u.exec(scene);
    if(roomInvite){
      const status=scene.startsWith(roomInvite[0]+VICTORIA_HOME_CONFIRMED) ? VICTORIA_HOME_CONFIRMED : VICTORIA_HOME_SCHEDULED;
      return roomInvite[1]+". Макс может позвать Викторию. "+status;
    }
  }
  if (title === SOFIA_HOME_TITLE) {
    const exact=/^Локация: ([^.]+)\. (София первой обращается к Максу|Макс хочет поговорить с Софией)[.;]/u.exec(scene);
    if(exact)return exact[1]+". "+exact[2]+".";
    const roomInvite=/^Локация: ([^.]+)\. Макс хочет позвать Софию в эту комнату\. /u.exec(scene);
    if(roomInvite){
      const status=scene.startsWith(roomInvite[0]+SOFIA_HOME_CONFIRMED) ? "София дома, но её присутствие в этой комнате не подтверждено." : "По распорядку София может быть дома.";
      return roomInvite[1]+". Макс может позвать Софию. "+status;
    }
    if (scene.startsWith(SOFIA_HOME_OPENING + SOFIA_HOME_CONFIRMED)) {
      return "Макс и София дома. Макс хочет с ней поговорить.";
    }
    if (scene.startsWith(SOFIA_HOME_OPENING + SOFIA_HOME_SCHEDULED)) {
      return "Макс дома. По распорядку София может быть дома, и он хочет её позвать.";
    }
  }

  for (const [prefix, stops] of [
    ["Встреча в городе — ", [" Точную первую реплику выбирает сам персонаж", " Персонаж вправе продолжить свои дела"]],
    ["Встреча — ", [" Персонаж самостоятельно решает, как ответить"]],
  ]) {
    if (!title.startsWith(prefix) || !scene.startsWith("Локация: ")) continue;
    const name = title.slice(prefix.length);
    if (!name || !scene.includes(name)) continue;
    for (const stop of stops) {
      const end = scene.indexOf(stop);
      if (end > 0) return scene.slice(0, end);
    }
  }
  return scene;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const eligible=character=>uuidPattern.test(String(character?.id||""))&&/^\d{1,3}$/.test(String(character.age).trim())&&Number(character.age)>=18&&Number(character.age)<=120&&String(character.name||"").trim().toLocaleLowerCase("ru-RU")!=="макс";

// Only project a private position at the player's actual room, never into
// the global map or schedule. A stale/conflicting position is not evidence.
export function localPrivateMeetingPresence({character,person,locationId,now=new Date(),cityNow=now,blocked=false}={}){
 const location=getCityLocation(locationId);
 if(isStripClubArea(locationId)&&!isStripClubOpen(cityNow))return null;
 if(blocked||!eligible(character)||!location?.private||location.id==="home"||person?.private_zone_id!==location.id||
  person.public_location_id||person.living_world_trip_id)return null;
 if(readConfirmedPrivatePosition(person,now)?.locationId!==location.id)return null;
 const presence={characterId:String(character.id),name:character.name,locationId:location.id,activity:"Находится здесь",presenceSource:"local_confirmed"};
 const quietActivity=projectQuietPresenceActivity(presence,person);
 return quietActivity?{...presence,quietActivity}:presence;
}

export function buildCityMeeting({ character, locationId, expectedLocationId, now = new Date(), initiatedByCharacter = false, presence = undefined, confirmedSharedHome = false, scheduledSharedHome = false }) {
  const location = getCityLocation(locationId);
  if (isStripClubArea(locationId)&&!isStripClubOpen(now)) return null;
  if (!location || location.id !== expectedLocationId || !uuidPattern.test(String(character?.id || ""))) return null;
  const samePrivateRoom=location.private&&eligible(character)&&presence?.presenceSource==="local_confirmed"&&
    presence.locationId===location.id&&String(presence.characterId)===String(character.id);
  if(samePrivateRoom&&isSharedHomeLocation(location.id)&&
      String(character.name||"").trim().toLocaleLowerCase("ru-RU")==="софия"){
    if(initiatedByCharacter&&!cityAllowsLocalConversationInitiative(location.id))return null;
    return {characterId:String(character.id),title:SOFIA_HOME_TITLE,scene:"Локация: "+location.name+". "+
      (initiatedByCharacter?"София первой обращается к Максу. Слова выбирает сама. Макс ещё не ответил.":"Макс хочет поговорить с Софией; она может ответить или продолжить свои дела.")+
      " Обычный разговор дома в одной комнате. Учитывай память и отношения. Не приписывай Максу действий, слов или чувств."};
  }
  if(isSharedHomeLocation(location.id)&&isVictoriaHouseholdResident(character)&&!samePrivateRoom){
    if(!eligible(character)||initiatedByCharacter||(!confirmedSharedHome&&!scheduledSharedHome))return null;
    const room=location.id==="home"?getCityLocation("homehall"):location;
    return {characterId:String(character.id),title:VICTORIA_HOME_TITLE,homeInvitation:true,ordinaryConversation:true,
      scene:"Локация: "+room.name+". Макс хочет позвать Викторию для обычного разговора. "+
        (confirmedSharedHome?VICTORIA_HOME_CONFIRMED:VICTORIA_HOME_SCHEDULED)+
        " Не утверждай, что Виктория уже рядом. Она может отозваться, подойти, попросить подождать или отказаться. "+
        " Не меняй позицию Макса и не приписывай ему действий, слов или чувств. Учитывай память и отношения."};
  }
  if(isSharedHomeLocation(location.id) && (location.id==="home" || confirmedSharedHome || scheduledSharedHome) && !(isVictoriaHouseholdResident(character)&&samePrivateRoom)){
    if((!confirmedSharedHome&&!scheduledSharedHome)||initiatedByCharacter||String(character.name||"").trim().toLocaleLowerCase("ru-RU")!=="софия"||!/^\d{1,3}$/.test(String(character.age).trim())||Number(character.age)<18||Number(character.age)>120)return null;
    const room=location.id==="home" ? getCityLocation("homehall") : location;
    return {characterId:String(character.id),title:SOFIA_HOME_TITLE,homeInvitation:true,
      scene:"Локация: "+room.name+". Макс хочет позвать Софию в эту комнату. "+
        (confirmedSharedHome?SOFIA_HOME_CONFIRMED:SOFIA_HOME_SCHEDULED)+
        " Не подтверждено, что София уже в этой комнате. Макс может позвать её. "+
        " Не отвечай так, будто София уже рядом: она может отозваться, сама подойти или попросить подождать. "+
        " Если она подходит, сначала опиши её приход в выбранную комнату, а не смену позиции Макса. "+
        " Учитывай память и отношения. Не приписывай Максу действий, слов или чувств."};
  }
  if(location.private){
    if(!samePrivateRoom||(initiatedByCharacter&&!cityAllowsLocalConversationInitiative(location.id)))return null;
    const name=String(character.name).replace(/[\r\n]+/g," ").trim().slice(0,80);
    return {characterId:String(character.id),title:"Встреча — "+name,scene:"Локация: "+location.name+". Макс и "+name+" находятся в одной локации. "+(initiatedByCharacter?name+" начинает разговор; Макс ещё не ответил.":"Макс хочет начать обычную беседу. Персонаж самостоятельно решает, как ответить и продолжать ли общение.")+" Учитывай память и отношения. Не приписывай Максу действий, слов или чувств."};
  }
  const visitor = presence === undefined ? getCityVisitors([character], location.id, now)[0] :
    presence && String(presence.characterId) === String(character.id) && presenceMatchesMeeting(presence, location.id) ? presence : null;
  if (!visitor || !/^\d{1,3}$/.test(String(character.age).trim()) || Number(character.age) < 18 || Number(character.age) > 120 || String(character.name || "").trim().toLocaleLowerCase("ru-RU") === "макс") return null;
  const name = String(character.name).replace(/[\r\n]+/g, " ").trim().slice(0, 80);
  return {
    characterId: visitor.characterId,
    title: "Встреча в городе — " + name,
    scene: "Локация: " + location.name + ". " + (initiatedByCharacter
      ? name + " замечает Макса, самостоятельно обращается к нему. Точную первую реплику выбирает сам персонаж, исходя из повода, своей манеры речи и того, насколько они знакомы. Макс ещё не ответил. Не приписывай Максу действий, слов или чувств."
      : "Макс подходит к персонажу " + name + " и хочет поздороваться. Персонаж вправе продолжить свои дела, ответить или отказаться от разговора.") + " Ранее установленные знакомства сохраняются. Начало обычной беседы в общественном месте." + (location.id === "stripclubrestroom" ? " Встреча происходит только в общей зоне у умывальников, без входа в кабинки и без вторжения в личное пространство." : ""),
  };
}

export function cityMeetingButtons(visitors, locationId) {
  if (!getCityLocation(locationId) || locationId === "home") return [];
  return visitors.filter(item => uuidPattern.test(String(item.characterId || ""))).map(item => ({
    label: "Подойти: " + String(item.name).slice(0, 64),
    callback: "city_meet_" + locationId + "_" + item.characterId,
  }));
}
