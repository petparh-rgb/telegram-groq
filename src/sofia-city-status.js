import {residentIsVacationing,vacationDueForResident} from "./living-world/vacation-flow.js";
import { getCityLocation } from "./city-navigation.js";
import { readConfirmedPrivatePosition } from "./city-private-position.js";
import { projectWorldLocation } from "./city-world-location.js";
import { getCityZoneRoutine } from "./city-routines.js";
import { confirmedSharedHome, isHomeScheduleActivity, isSofiaHomeMorning } from "./shared-home-presence.js";
import { isLiveResidentInTransit } from "./living-world/live-executor.js";

const isSofia = person => String(person.name || "").trim().toLocaleLowerCase("ru-RU") === "софия";
const clean = value => String(value || "").replace(/\s+/gu, " ").trim().slice(0, 180);

export function projectSofiaCityStatus({ row, roster, currentId, cityNow, now, blocked = () => false, witnessedEncounter }) {
  const sofia = roster.find(isSofia);
  if (!sofia) return null;
  const world = row?.world_state;
  const people = world?.per_character || {};
  const id = String(sofia.id);
  const position = people[id];
  const unknown = { status: "unknown", location: "", activity: "", nearby: [] };
  if(residentIsVacationing(world,id))return {...unknown,status:"away",activity:"Отдых за городом",
    dueCityAt:vacationDueForResident(world,world?.living_world_vacations?.worldId,id,cityNow.getTime(),now.getTime())};
  if (blocked(id)) return unknown;
  if (isLiveResidentInTransit(world, id)) return { ...unknown, status: "transit" };

  const morning = isSofiaHomeMorning(sofia, cityNow);
  const expiredMorning = !morning && (position?.shared_home_morning ||
    (!position?.private_zone_id && !position?.public_location_id && isHomeScheduleActivity(position?.current_activity)));
  const readPosition = personId => {
    if (blocked(personId) || isLiveResidentInTransit(world, personId)) return null;
    const room = readConfirmedPrivatePosition(people[personId], now);
    return room?.locationId === currentId ? room : projectWorldLocation(row, personId, now);
  };
  const observed = expiredMorning ? null : readPosition(id);
  const activityAt = Date.parse(position?.last_background_update_at);
  const activity = observed && activityAt === Date.parse(observed.observedAt) && !isHomeScheduleActivity(position?.current_activity)
    ? clean(position.current_activity) : "";
  if (observed) {
    const nearby = roster.filter(person => String(person.id) !== id).filter(person => {
      const other = readPosition(String(person.id));
      return other?.locationId === observed.locationId && other.observedAt === observed.observedAt;
    }).map(person => clean(person.name)).filter(Boolean).slice(0, 8);
    const witnessed = observed.locationId === currentId && witnessedEncounter?.locationId === currentId &&
      witnessedEncounter.characterIds?.includes(id) ? clean(witnessedEncounter.text) : "";
    return { status: "confirmed", location: getCityLocation(observed.locationId).name,
      observedAt: observed.observedAt, activity: witnessed || activity, nearby };
  }
  if (!expiredMorning && confirmedSharedHome(row, sofia, now)) {
    return { ...unknown, status: "confirmed", location: "Дом",
      observedAt: position.shared_home_at || position.private_zone_at || position.last_background_update_at };
  }
  const route = getCityZoneRoutine(sofia, cityNow);
  const location = getCityLocation(route?.locationId);
  return (location && !location.private) || morning ? {
    ...unknown, status: "scheduled", location: morning ? "Дом" : location.name,
    activity: morning ? "По распорядку до 10:00" : clean(route.activity),
  } : unknown;
}
