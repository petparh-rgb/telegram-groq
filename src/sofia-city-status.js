import {residentIsVacationing,vacationDueForResident,groupVacationField} from "./living-world/vacation-flow.js";
import { CITY_LOCATIONS, cityPlaceDisplayName, cityPlaceIdentity, getCityLocation, isSharedHomeLocation } from "./city-navigation.js";
import { readConfirmedPrivatePosition } from "./city-private-position.js";
import { isPublicMovementLocation, projectWorldLocation } from "./city-world-location.js";
import { getCityZoneRoutine } from "./city-routines.js";
import { confirmedSharedHome, isHomeScheduleActivity, isSofiaHomeMorning } from "./shared-home-presence.js";
import { isLiveResidentInTransit } from "./living-world/live-executor.js";

const isSofia = person => String(person.name || "").trim().toLocaleLowerCase("ru-RU") === "софия";
const publicBuildingsWithRooms = new Set(CITY_LOCATIONS.filter(l => isPublicMovementLocation(l.id))
  .map(l => cityPlaceIdentity(l.id)).filter(place => place?.roomId).map(place => place.buildingId));
const exactPlace = locationId => {
  if (isSharedHomeLocation(locationId) && locationId !== "home") return "Дом / " + getCityLocation(locationId).name;
  const name = cityPlaceDisplayName(locationId);
  return publicBuildingsWithRooms.has(locationId) ? name + " · помещение не подтверждено" : name;
};
const clean = value => String(value || "").replace(/\s+/gu, " ").trim().slice(0, 180);

export function projectSofiaCityStatus({ row, roster, currentId, cityNow, now, blocked = () => false, witnessedEncounter }) {
  const sofia = roster.find(isSofia);
  if (!sofia) return null;
  const world = row?.world_state;
  const people = world?.per_character || {};
  const id = String(sofia.id);
  const position = people[id];
  const unknown = { status: "unknown", location: "", activity: "", nearby: [] };
  if(residentIsVacationing(world,id))return {...unknown,status:"away",activity:position?.current_activity==="Перелёт на побережье"?"В перелёте":"Отдых за городом",
    dueCityAt:vacationDueForResident(world,world?.[groupVacationField]?.worldId??world?.living_world_vacations?.worldId,id,cityNow.getTime(),now.getTime())};
  if (blocked(id)) return unknown;
  if (isLiveResidentInTransit(world, id)) return { ...unknown, status: "transit" };

  const morning = isSofiaHomeMorning(sofia, cityNow);
  const expiredMorning = !morning && !position?.public_location_id && (position?.shared_home_morning ||
    (!position?.private_zone_id && isHomeScheduleActivity(position?.current_activity)));
  const readPosition = personId => {
    if (blocked(personId) || isLiveResidentInTransit(world, personId)) return null;
    const room = readConfirmedPrivatePosition(people[personId], now);
    if (room?.locationId === currentId) return room;
    const point = projectWorldLocation(row, personId, now);
    return isPublicMovementLocation(point?.locationId) ? point : null;
  };
  const home = !expiredMorning && !position?.living_world_home_egress && confirmedSharedHome(row, sofia, now);
  const homeRoom = home ? readConfirmedPrivatePosition(position, now) : null;
  // The owner view may show Sofia’s room at the shared home, but does not
  // reveal private activities or companions to Max from another room.
  if (homeRoom && homeRoom.locationId !== currentId) return {
    ...unknown, status: "confirmed", location: exactPlace(homeRoom.locationId), observedAt: homeRoom.observedAt,
  };
  const observed = expiredMorning || position?.living_world_home_egress ? null : readPosition(id);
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
    return { status: "confirmed", location: exactPlace(observed.locationId),
      observedAt: observed.observedAt, activity: witnessed || activity, nearby };
  }
  if (home) {
    return { ...unknown, status: "confirmed", location: "Дом · комната не подтверждена",
      observedAt: position.shared_home_at || position.private_zone_at || position.last_background_update_at };
  }
  const route = getCityZoneRoutine(sofia, cityNow);
  const location = getCityLocation(route?.locationId);
  return (location && !location.private) || morning ? {
    ...unknown, status: "scheduled", location: morning ? "Дом" : location.name,
    activity: morning ? "По распорядку до 10:00" : clean(route.activity),
  } : unknown;
}
