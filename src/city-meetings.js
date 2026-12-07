import { getCityLocation } from "./city-navigation.js";
import { getCityVisitors } from "./city-routines.js";
import { presenceMatchesMeeting } from "./city-presence.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildCityMeeting({ character, locationId, expectedLocationId, now = new Date(), initiatedByCharacter = false, presence = undefined, confirmedSharedHome = false }) {
  const location = getCityLocation(locationId);
  if (!location || location.id !== expectedLocationId || !uuidPattern.test(String(character?.id || ""))) return null;
  if(location.id==="home"){
    if(!confirmedSharedHome||initiatedByCharacter||String(character.name||"").trim().toLocaleLowerCase("ru-RU")!=="софия"||!/^\d{1,3}$/.test(String(character.age).trim())||Number(character.age)<18||Number(character.age)>120)return null;
    return {characterId:String(character.id),title:"Разговор дома — София",scene:"Локация: общий дом Макса и Софии. Они находятся дома одновременно. Макс хочет поговорить с Софией. Продолжай обычный разговор с учётом их отношений, характера и известных событий. Не приписывай Максу действий, слов или чувств. София сама выбирает, как ответить."};
  }
  if(location.private)return null;
  const visitor = presence === undefined ? getCityVisitors([character], location.id, now)[0] :
    presence && String(presence.characterId) === String(character.id) && presenceMatchesMeeting(presence, location.id) ? presence : null;
  if (!visitor || !/^\d{1,3}$/.test(String(character.age).trim()) || Number(character.age) < 18 || Number(character.age) > 120 || String(character.name || "").trim().toLocaleLowerCase("ru-RU") === "макс") return null;
  const name = String(character.name).replace(/[\r\n]+/g, " ").trim().slice(0, 80);
  return {
    characterId: visitor.characterId,
    title: "Встреча в городе — " + name,
    scene: "Локация: " + location.name + ". " + (initiatedByCharacter
      ? name + " замечает Макса, самостоятельно обращается к нему и говорит: «Привет, Макс!» Макс ещё не ответил. Продолжай с учётом характера, актуальных дел и ранее установленных отношений. Не приписывай Максу действий, слов или чувств."
      : "Макс подходит к персонажу " + name + " и хочет поздороваться. Персонаж вправе продолжить свои дела, ответить или отказаться от разговора.") + " Ранее установленные знакомства сохраняются. Начало обычной беседы в общественном месте.",
  };
}

export function cityMeetingButtons(visitors, locationId) {
  if (!getCityLocation(locationId) || locationId === "home") return [];
  return visitors.filter(item => uuidPattern.test(String(item.characterId || ""))).map(item => ({
    label: "Подойти: " + String(item.name).slice(0, 64),
    callback: "city_meet_" + locationId + "_" + item.characterId,
  }));
}
