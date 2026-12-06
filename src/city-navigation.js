import {attachCityZones} from "./city-zones.js";
import {NIGHT_CLUB_LAYOUT,isClubRoom,canEnterClubRoom} from "./night-club.js";
// A lightweight city layer. It does not generate dialogue, simulate private
// encounters, or write to the story, relationship or memory tables.
export const CITY_LOCATIONS = Object.freeze(attachCityZones([
  { id: "home", name: "Дом", private:true, links: ["residential"] },
  { id: "residential", name: "Жилой район", links: ["home", "park", "center"] },
  { id: "park", name: "Городской парк", links: ["residential", "waterfront"] },
  { id: "center", name: "Центр города", links: ["residential", "cafe", "office", "mall", "restaurant", "waterfront", "nightclub"] },
  { id: "cafe", name: "Кафе", links: ["center"] },
  { id: "office", name: "Деловой квартал", links: ["center"] },
  { id: "mall", name: "Торговый центр", links: ["center", "gym"] },
  { id: "gym", name: "Тренажёрный зал (ТЦ)", links: ["mall", "reception", "gymlounge"], description: "Тренировочная зона. В клубе есть стойка регистрации, зона отдыха, раздевалки и душевые для посетителей." },
  { id: "reception", name: "Ресепшен фитнес-клуба", links: ["gym"] },
  { id: "gymlounge", name: "Зона отдыха фитнес-клуба", links: ["gym"] },
  { id: "restaurant", name: "Ресторан", links: ["center"] },
  { id: "waterfront", name: "Набережная", links: ["park", "center"] },
  ...NIGHT_CLUB_LAYOUT.map(room=>({...room,description:room.id==="nightclub"?"Открыто с 22:00 до 06:00 по времени города. Выход доступен всегда.":undefined})),
]).map(location => Object.freeze({ ...location, links: Object.freeze(location.links) })));

const locationsById = new Map(CITY_LOCATIONS.map(location => [location.id, location]));

export function getCityLocation(id) {
  return locationsById.get(String(id || "")) || null;
}

export function formatCityClock(now = new Date()) {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(now);
}

export function cityView(state, now = new Date()) {
  const location = getCityLocation(state?.location_id ?? "home");
  if (!location) throw new Error("Unknown saved city location");
  return {
    location,
    positionUpdatedAt: state?.updated_at ?? null,
    neighbors: location.links.map(getCityLocation).filter(next=>validateCityMove(location.id,next.id,now)),
    clock: formatCityClock(now),
  };
}

export function validateCityMove(currentId, destinationId, now = new Date()) {
  const current = getCityLocation(currentId);
  const destination = getCityLocation(destinationId);
  if (!current || !destination || !current.links.includes(destination.id)) {
    return null;
  }
  if(isClubRoom(destination.id)&&!canEnterClubRoom(current.id,destination.id,now))return null;
  return destination;
}

export function createCityNavigation({ db, resolveWorldId, runExclusive, now = () => new Date(), cityNow = async () => now() }) {
  if ([db, resolveWorldId, runExclusive, now].some(fn => typeof fn !== "function")) {
    throw new TypeError("City navigation requires storage, world scope and lock");
  }

  async function getState(worldId) {
    const rows = await db("bot_city_positions", {
      world_id: "eq." + worldId, select: "world_id,location_id,updated_at", limit: "1",
    });
    if (!Array.isArray(rows)) throw new Error("Invalid city position response");
    return rows[0] || { world_id: worldId, location_id: "home" };
  }

  async function scope(chatId) {
    const worldId = await resolveWorldId(chatId);
    if (!worldId) throw new Error("City world not registered");
    return String(worldId);
  }

  async function view(chatId) {
    const worldId = await scope(chatId);
    return cityView(await getState(worldId), await cityNow(worldId));
  }

  async function move(chatId, destinationId) {
    const worldId = await scope(chatId);
    return runExclusive(worldId, async () => {
      const current = await getState(worldId);
      const time=await cityNow(worldId);
      const destination = validateCityMove(current.location_id, destinationId,time);
      if (!destination) return { moved: false, ...cityView(current,time) };
      const rows = await db("bot_city_positions", { on_conflict: "world_id" }, "POST", {
        world_id: worldId, location_id: destination.id, updated_at: now().toISOString(),
      }, "resolution=merge-duplicates,return=representation");
      if (!Array.isArray(rows) || rows.length !== 1
        || String(rows[0].world_id) !== worldId || rows[0].location_id !== destination.id) {
        throw new Error("City move was not confirmed");
      }
      return { moved: true, ...cityView(rows[0], time) };
    });
  }

  return { view, move };
}
