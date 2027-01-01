import {isVictoriaHouseholdResident} from "./city-victoria-household.js";
import {bankBetrayalField,bankCaseSofiaSeparation} from "./living-world/bank-betrayal-case.js";
import {currentPlacePhrase,currentPlaceInstruction} from "./city-dialogue-location.js";
import { readConfirmedPrivatePosition } from "./city-private-position.js";
import { cityPlaceIdentity, isSharedHomeLocation, isStripClubArea } from "./city-navigation.js";
import { isLiveResidentInTransit, isPublicMovementLocation, projectWorldLocation } from "./city-world-location.js";
import { cityClockPending, cityTimeAt, readCityClock } from "./city-clock.js";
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
  if (!isSofia(character)&&!isVictoriaHouseholdResident(character)) return null;
  if (!update) return previous?.shared_home_at || null;
  if (update.public_location_id || update.private_zone_id) return null;
  return /^(дома?|home)$/iu.test(String(update.location || "").trim()) ? at : null;
}
function separatedHome(row,now){
  const world=row?.world_state;
  return Boolean(world?.[bankBetrayalField]&&bankCaseSofiaSeparation(world,row.world_id??world[bankBetrayalField].worldId,
    cityTimeAt(readCityClock(world.city_clock),now.getTime()).getTime()));
}
function scheduledSharedHome(row, character, now) {
  const cityTime=cityTimeAt(readCityClock(row?.world_state?.city_clock), now.getTime());
  if(isVictoriaHouseholdResident(character)){
    const day=cityTime.getUTCDay(),hour=cityTime.getUTCHours()+cityTime.getUTCMinutes()/60;
    return !(day===3&&hour>=13&&hour<15||day===6&&hour>=14&&hour<16);
  }
  return !separatedHome(row,now)&&isSofiaHomeMorning(character,cityTime);
}
export function confirmedSharedHome(row, character, now = new Date()) {
  if ((!isSofia(character)&&!isVictoriaHouseholdResident(character))||(isSofia(character)&&separatedHome(row,now))) return false;
  const person = row?.world_state?.per_character?.[String(character.id)];
  if (person?.public_location_id || person?.living_world_trip_id || person?.living_world_vacation_id) return false;
  const room = readConfirmedPrivatePosition(person, now);
  if (person?.shared_home_morning && !scheduledSharedHome(row, character, now)) return false;
  const elapsed = now.getTime() - Date.parse(person?.shared_home_at || "");
  if (person?.private_zone_id) return Boolean(room && isSharedHomeLocation(room.locationId));
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 2*3600000;
}
export function sharedHomePresence(row, character, now = new Date()) {
  const world=row?.world_state, id=String(character?.id);
  const person=world?.per_character?.[id];
  if (person?.living_world_vacation_id || person?.living_world_trip_id ||
      person?.living_world_home_egress || world?.living_world_execution?.journeys?.[id]) return null;
  if (confirmedSharedHome(row, character, now)) return "confirmed";
  if (person?.public_location_id || person?.private_zone_id) return null;
  return scheduledSharedHome(row, character, now) ? "scheduled" : null;
}
// Keep the inbox's shorter freshness window. Neither a route's destination
// nor a calendar prediction is a resident's current position.
export function readDialoguePlace(world, character, realMs, {inbox=false}={}) {
  if (!character?.id || !Number.isSafeInteger(realMs) || realMs<0 ||
      realMs>8640000000000000 || !world || cityClockPending(world)) return null;
  const id=String(character.id), person=world.per_character?.[id];
  if (!person || person.living_world_vacation_id || person.living_world_home_egress) return null;
  const journey=world.living_world_execution?.journeys?.[id];
  if (journey || person.living_world_trip_id) {
    const clock=readCityClock(world.city_clock);
    return isLiveResidentInTransit(world,id) && Number.isSafeInteger(journey?.departRealMs) &&
      journey.departRealMs>=0 && journey.departRealMs<=realMs && realMs-journey.departRealMs<=45*60_000 &&
      (!clock || journey.clockRevision===clock.revision) ? {kind:"transit"} : null;
  }
  const row={world_state:world}, now=new Date(realMs);
  const point=projectWorldLocation(row,id,now);
  if (point && isPublicMovementLocation(point.locationId) && !isStripClubArea(point.locationId) &&
      (!inbox || realMs-Date.parse(point.observedAt)<=15*60_000)) return {kind:"public",id:point.locationId};
  if (!inbox && confirmedSharedHome(row,character,now)) return {kind:"home"};
  return null;
}

function confirmedHomeRoom(row,character,now){
  if(!confirmedSharedHome(row,character,now))return null;
  const id=readConfirmedPrivatePosition(row?.world_state?.per_character?.[String(character.id)],now)?.locationId;
  return id&&isSharedHomeLocation(id)?cityPlaceIdentity(id):null;
}
const currentQuestion=/^(?:(?:софия|роман|привет|скажи|подскажи|пожалуйста|ну|а)[, ]+)*(?:ты (?:сейчас )?где(?: сейчас| находишься)?|где ты(?: сейчас)?(?: находишься)?|где сейчас(?: ты)?|ты (?:сейчас |уже |еще )?(?:дома|в ресторане|в кафе|в зале|в парке|в дороге)|где (?:ты )?находишься)(?:,? (?:софия|роман))?$/iu;
export function asksCurrentLocation(question) {
  const text=String(question||"").replace(/ё/giu,"е").replace(/\s+/gu," ");
  return text.split(/[?!.…;]+/u).some(part=>{
    const clause=part.trim();
    return currentQuestion.test(clause) ||
      (clause.includes(",") && currentQuestion.test(clause.slice(clause.lastIndexOf(",")+1).trim()));
  });
}

export function ownLocationReply(row, character, question, now = new Date()) {
  if (!asksCurrentLocation(question)) return null;
  const place=readDialoguePlace(row?.world_state,character,now.getTime());
  if (place?.kind==="home") {
    const room=confirmedHomeRoom(row,character,now);
    return room&&room.locationId!=="homebathroom"?"Я дома. Сейчас я здесь: «"+room.locationName+"».":"Я дома.";
  }
  const phrase=currentPlacePhrase(place);
  return phrase ? "Я сейчас "+phrase+"." : "Моё текущее местоположение пока не подтверждено.";
}

export function sharedHomeContext(row, character, now = new Date()) {
  const place=readDialoguePlace(row?.world_state,character,now.getTime());
  if (place?.kind!=="home") return currentPlaceInstruction(place);
  const room=confirmedHomeRoom(row,character,now);
  return "Подтверждённое местоположение: общий дом Макса и Софии (ID: home). "+
    (room?"Точная комната: "+room.locationName+" (ID: "+room.locationId+"). "+(room.locationId==="homebathroom"?"Личные дела. Не объявляй занятие другим персонажам.":""):"Точная комната не подтверждена.");
}
