import { cityTimeAt, readCityClock } from "./city-clock.js";
import { CITY_LOCATIONS, isSharedHomeLocation } from "./city-navigation.js";
import { getCityRoutine, registeredRoutine } from "./city-routines.js";

export const IDLE_CITY_SCENE_MS = 10 * 60_000;
const obligations = new Set(["Рабочие дела", "Работа в зале", "Тренировка", "Дома по расписанию", "Личные дела"]);
const building = location => location?.parent || location?.id;

export function idleCitySceneDeparture({ story, current, participants, clock, lastActivity, lastViewed, now }) {
  const validatedClock = readCityClock(clock);
  if (!validatedClock || !Number.isFinite(lastActivity) || !Number.isFinite(lastViewed) ||
      now - Math.max(lastActivity, lastViewed) < IDLE_CITY_SCENE_MS ||
      lastActivity < validatedClock.realAnchorMs || !current) return null;
  const scene = String(story.scene || "");
  const home = story.title === "Разговор дома — София" && scene.startsWith("Локация: общий дом Макса и Софии. ");
  const ordinary = /^(?:Встреча в городе|Встреча) — /u.test(story.title || "") && scene.startsWith("Локация: ");
  if (home ? !isSharedHomeLocation(current.id) : !ordinary || !CITY_LOCATIONS.some(location =>
    building(location) === building(current) && scene.startsWith("Локация: " + location.name + ". "))) return null;

  const start = cityTimeAt(validatedClock, lastActivity);
  const end = cityTimeAt(validatedClock, now);
  const destination = (character, time) => {
    const routine = getCityRoutine(character, time);
    if (!routine || !(obligations.has(routine.activity) || registeredRoutine(character, time))) return null;
    return building(CITY_LOCATIONS.find(location => location.id === routine.locationId));
  };
  return participants.find(character => {
    const due = destination(character, end);
    return due && due !== building(current) && due !== destination(character, start);
  }) || null;
}
