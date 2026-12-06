import { getCityLocation } from "./city-navigation.js";
import { projectWorldLocation } from "./city-world-location.js";
import { cityTimeAt, readCityClock } from "./city-clock.js";
const isSofia = person => String(person?.name || "").trim().toLocaleLowerCase("ru-RU") === "софия";
export function isSofiaHomeMorning(character, cityTime) {
  const hour = cityTime.getUTCHours();
  return isSofia(character) && hour >= 6 && hour < 10;
}
export function sharedHomeAt(character, update, previous, at) {
  if (!isSofia(character)) return null;
  if (!update) return previous?.shared_home_at || null;
  if (update.public_location_id || update.private_zone_id) return null;
  return /^(дом|home)$/iu.test(String(update.location || "").trim()) ? at : null;
}
export function confirmedSharedHome(row, character, now = new Date()) {
  if (!isSofia(character)) return false;
  const person = row?.world_state?.per_character?.[String(character.id)];
  if (person?.shared_home_morning && !isSofiaHomeMorning(character,
    cityTimeAt(readCityClock(row.world_state.city_clock), now.getTime()))) return false;
  const elapsed = now.getTime() - Date.parse(person?.shared_home_at || "");
  return !person?.public_location_id && Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 2*3600000;
}
export function ownLocationReply(row, character, question, now = new Date()) {
  if (!/^(?:софия[,! ]+|роман[,! ]+)?(?:ты (?:сейчас )?где|где ты(?: сейчас)?|ты (?:сейчас )?дома|ты (?:сейчас )?в зале|где (?:ты )?находишься)[?!.\s]*$/iu.test(String(question || "").trim())) return null;
  if (confirmedSharedHome(row, character, now)) return "Я дома.";
  const loc = projectWorldLocation(row, character.id, now);
  if (loc) return "Я сейчас здесь: " + getCityLocation(loc.locationId).name + ".";
  return "Моё текущее местоположение пока не подтверждено.";
}
export function sharedHomeContext(row, character, now = new Date()) {
  if (confirmedSharedHome(row, character, now)) return "Подтверждённое местоположение: общий дом Макса и Софии.";
  const loc = projectWorldLocation(row, character.id, now);
  return loc ? "Последняя подтверждённая позиция: " + getCityLocation(loc.locationId).name + ". Не утверждай, что сейчас находишься в другом месте." : "Точная текущая позиция не подтверждена. Не выдумывай местоположение и не обещай, что тебя можно застать в конкретном месте.";
}
