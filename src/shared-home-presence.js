import { readConfirmedPrivatePosition } from "./city-private-position.js";
import { cityPlaceDisplayName, cityPlaceIdentity, isSharedHomeLocation } from "./city-navigation.js";
import { projectWorldLocation } from "./city-world-location.js";
import { cityTimeAt, readCityClock } from "./city-clock.js";
const isSofia = person => String(person?.name || "").trim().toLocaleLowerCase("ru-RU") === "софия";
export const isHomeScheduleActivity = activity => /^дома? по (?:утреннему )?(?:расписанию|распорядку)(?: до 10(?::00)?)?[.!]?$/iu.test(String(activity || "").trim());
export function isSofiaHomeMorning(character, cityTime) {
  const hour = cityTime.getUTCHours();
  return isSofia(character) && hour >= 6 && hour < 10;
}
export function sofiaMorningRoom(cityTime, proposedRoom, sceneRoom) {
  if (isSharedHomeLocation(proposedRoom) && proposedRoom !== "home" &&
      (proposedRoom !== "homehall" || sceneRoom === proposedRoom)) return proposedRoom;
  if (cityTime.getUTCHours() < 7) return "homebedroom";
  if (cityTime.getUTCHours() < 9) return "homekitchen";
  return "homeliving";
}
export function sharedHomeAt(character, update, previous, at) {
  if (!isSofia(character)) return null;
  if (!update) return previous?.shared_home_at || null;
  if (update.public_location_id || update.private_zone_id) return null;
  return /^(дома?|home)$/iu.test(String(update.location || "").trim()) ? at : null;
}
function scheduledSharedHome(row, character, now) {
  return isSofiaHomeMorning(character, cityTimeAt(readCityClock(row?.world_state?.city_clock), now.getTime()));
}
export function confirmedSharedHome(row, character, now = new Date()) {
  if (!isSofia(character)) return false;
  const person = row?.world_state?.per_character?.[String(character.id)];
  if (person?.public_location_id || person?.living_world_trip_id || person?.living_world_vacation_id) return false;
  const room = readConfirmedPrivatePosition(person, now);
  if (person?.shared_home_morning && !scheduledSharedHome(row, character, now)) return false;
  const elapsed = now.getTime() - Date.parse(person?.shared_home_at || "");
  if (person?.private_zone_id) return Boolean(room && isSharedHomeLocation(room.locationId));
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 2*3600000;
}
export function sharedHomePresence(row, character, now = new Date()) {
  if(row?.world_state?.per_character?.[String(character?.id)]?.living_world_vacation_id)return null;
  if (confirmedSharedHome(row, character, now)) return "confirmed";
  return scheduledSharedHome(row, character, now) ? "scheduled" : null;
}
function confirmedHomeRoom(row,character,now){
  if(!confirmedSharedHome(row,character,now))return null;
  const id=readConfirmedPrivatePosition(row?.world_state?.per_character?.[String(character.id)],now)?.locationId;
  return id&&isSharedHomeLocation(id)?cityPlaceIdentity(id):null;
}
export function ownLocationReply(row, character, question, now = new Date()) {
  if (!/^(?:софия[,! ]+|роман[,! ]+)?(?:ты (?:сейчас )?где|где ты(?: сейчас)?|ты (?:сейчас )?дома|ты (?:сейчас )?в зале|где (?:ты )?находишься)[?!.\s]*$/iu.test(String(question || "").trim())) return null;
  const presence = sharedHomePresence(row, character, now);
  if (presence === "confirmed") {
    const room=confirmedHomeRoom(row,character,now);
    return room&&room.locationId!=="homebathroom"?"Я дома. Сейчас я здесь: «"+room.locationName+"».":"Я дома.";
  }
  if (presence === "scheduled") return "По утреннему распорядку я дома до десяти.";
  const loc = projectWorldLocation(row, character.id, now);
  if (loc) return "Я сейчас здесь: " + cityPlaceDisplayName(loc.locationId) + ".";
  return "Моё текущее местоположение пока не подтверждено.";
}
export function sharedHomeContext(row, character, now = new Date()) {
  const presence = sharedHomePresence(row, character, now);
  if (presence === "confirmed") {
    const room=confirmedHomeRoom(row,character,now);
    return "Подтверждённое местоположение: общий дом Макса и Софии (ID: home). "+
      (room?"Точная комната: "+room.locationName+" (ID: "+room.locationId+"). "+(room.locationId==="homebathroom"?"Личные дела. Не объявляй занятие другим персонажам.":""):"Точная комната не подтверждена.");
  }
  if (presence === "scheduled") return "По утреннему распорядку София дома до 10:00 по времени города. Не опирайся на более раннюю публичную отметку.";
  const loc = projectWorldLocation(row, character.id, now);
  return loc ? "Последняя подтверждённая позиция: " + cityPlaceDisplayName(loc.locationId) + ". Не утверждай, что сейчас находишься в другом месте." : "Точная текущая позиция не подтверждена. Не выдумывай местоположение и не обещай, что тебя можно застать в конкретном месте.";
}
