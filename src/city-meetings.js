import {cityClockPending,readCityClock,cityTimeAt} from "./city-clock.js";
import {cityPlayerMeetingAt,projectCityPlayerInvitations} from "./city-player-invitations.js";
import {projectWorldLocation} from "./city-world-location.js";
import {isResidentOriginPosition} from "./living-world/resident-origins.js";
import {projectQuietPresenceActivity} from "./city-quiet-presence.js";
import { getCityLocation, isSharedHomeLocation, isStripClubArea, isStripClubOpen } from "./city-navigation.js";
import { getCityVisitors } from "./city-routines.js";
import { presenceMatchesMeeting } from "./city-presence.js";
import { cityAllowsLocalConversationInitiative } from "./city-initiative.js";
import { readConfirmedPrivatePosition } from "./city-private-position.js";

const SOFIA_HOME_TITLE = "Разговор дома — София";
const SOFIA_HOME_OPENING = "Локация: общий дом Макса и Софии. ";
const SOFIA_HOME_CONFIRMED = "Они находятся дома одновременно.";
const SOFIA_HOME_SCHEDULED = "По распорядку София может быть дома. Её точная позиция не подтверждена.";

export function cityMeetingSceneForDisplay(title, scene) {
  if (typeof scene !== "string" || typeof title !== "string") return scene;
  if (title === SOFIA_HOME_TITLE) {
    const exact=/^Локация: ([^.]+)\. (София первой обращается к Максу|Макс хочет поговорить с Софией)[.;]/u.exec(scene);
    if(exact)return exact[1]+". "+exact[2]+".";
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

// A two-hour map observation is not proof of attendance. Require a live
// position in the appointment's travel window, on the current clock anchor.
function playerArrivalEvidence({world,worldId,characterId,locationId,invitationId,realMs}){
 const clock=readCityClock(world?.city_clock);
 if(!Number.isSafeInteger(realMs)||realMs<0||world?.city_clock!=null&&!clock||clock?.paused||
    cityClockPending(world)||world?.pending_incoming_call||world?.living_world_execution?.journeys?.[characterId])return null;
 const cityMs=cityTimeAt(clock,realMs).getTime();
 const item=cityPlayerMeetingAt(world,characterId,cityMs);
 if(!item||item.id!==invitationId||item.locationId!==locationId||cityMs<item.startsAt)return null;
 const position=projectWorldLocation({world_state:world},characterId,new Date(realMs));
 if(position?.locationId!==locationId||isResidentOriginPosition(world,worldId,characterId,position))return null;
 const at=Date.parse(position.observedAt);
 if(clock&&at<clock.realAnchorMs)return null;
 const observedCity=cityTimeAt(clock,at).getTime();
 if(observedCity<item.createdAt||observedCity<item.startsAt-30*60000||observedCity>=item.endsAt)return null;
 const journal=world?.living_world_execution?.journal;
 if(journal!=null&&(!Array.isArray(journal)||journal.length>128))return null;
 for(const e of journal??[]){
  if(e?.actorId!==characterId||e.worldId!==worldId||!["arrive","depart","cancel_journey"].includes(e.type))continue;
  const moved=Date.parse(e.recordedAt);
  if(!Number.isFinite(moved)||moved>at)return null;
  if(moved===at&&(e.type!=="arrive"||e.locationId!==locationId||e.replayed))return null;
 }
 const wait=item.waiting;
 const renewed=clock&&wait&&wait.worldId===worldId&&wait.invitationId===invitationId&&
   wait.characterId===characterId&&wait.locationId===locationId&&wait.arrivedAt===at&&wait.revision===clock.revision&&
   Number.isSafeInteger(wait.checkedAt)&&wait.checkedAt>=at&&wait.checkedAt<=realMs&&
   cityTimeAt(clock,wait.checkedAt).getTime()>=item.startsAt;
 const checkedAt=renewed?wait.checkedAt:at;
 if(realMs-checkedAt>15*60000)return null;
 return {position,checkedAt};
}

export function confirmedCityPlayerArrival(args){
 return playerArrivalEvidence(args)?.position??null;
}

// Expose a button decision only in Max's current room. This read never
// refreshes the wait, and opening still checks the locked server snapshot.
export function playerInvitationsForMap({world,worldId,roster,locationId,realMs}){
 const cityMs=cityTimeAt(world?.city_clock,realMs).getTime();
 return projectCityPlayerInvitations(world,roster,cityMs).map(item=>({
  ...item,canJoin:item.due&&item.locationId===locationId&&Boolean(confirmedCityPlayerArrival({
   world,worldId,locationId,realMs,characterId:item.characterId,invitationId:item.id
  }))
 }));
}

// The live executor chose to wait here. A fresh observation is required
// even when the guest was already at the venue and needed no trip. Never
// change the original map timestamp or promote an expired observation.
export function observeWaitingPlayerGuest({world,worldId,characterId,locationId,invitationId,realMs}){
 const proof=playerArrivalEvidence({world,worldId,characterId,locationId,invitationId,realMs});
 if(!proof||!world.city_clock||realMs-proof.checkedAt<10*60000)return world;
 const waiting={worldId,invitationId,characterId,locationId,revision:world.city_clock.revision,
  arrivedAt:Date.parse(proof.position.observedAt),checkedAt:realMs};
 const ledger=world.city_player_invitations;
 const items=ledger.items.map(item=>item.id===invitationId?{...item,waiting}:item);
 return {...world,city_player_invitations:{...ledger,items}};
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
  if(isSharedHomeLocation(location.id) && (location.id==="home" || confirmedSharedHome || scheduledSharedHome)){
    if((!confirmedSharedHome&&!scheduledSharedHome)||initiatedByCharacter||String(character.name||"").trim().toLocaleLowerCase("ru-RU")!=="софия"||!/^\d{1,3}$/.test(String(character.age).trim())||Number(character.age)<18||Number(character.age)>120)return null;
    return {characterId:String(character.id),title:SOFIA_HOME_TITLE,scene:SOFIA_HOME_OPENING + (confirmedSharedHome ? SOFIA_HOME_CONFIRMED : SOFIA_HOME_SCHEDULED + " Макс может позвать её. Покажи ответ только если София может услышать и сама решит отозваться.") + " Макс хочет поговорить с Софией. Если они в разных комнатах, София может отозваться или подойти сама. Продолжай обычный разговор с учётом их отношений, характера и известных событий. Не приписывай Максу действий, слов или чувств. София сама выбирает, как ответить."};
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
