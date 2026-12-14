import {attachCityZones} from "./city-zones.js";
import {NIGHT_CLUB_LAYOUT,isClubRoom,canEnterClubRoom} from "./night-club.js";
// A separate interior: the main hall is the only entrance, and each
// room has an unconditionally available exit to the main hall.
const stripClubHallDoors = Object.freeze(["stripclubvip","stripclubprivate","stripclubrestroom"]);
export const STRIP_CLUB_STALL_ID = "stripclubstall";
export const HOTEL_LOBBY_ID = "hotel";
export const HOTEL_ROOM_ID = "hotelroom";
// These rooms are reservations/consent gated, not ordinary destinations.
export const isNegotiatedCityRoom = id => id === STRIP_CLUB_STALL_ID || id === HOTEL_ROOM_ID;
export const STRIP_CLUB_ROOM_IDS = Object.freeze([...stripClubHallDoors,STRIP_CLUB_STALL_ID]);
const stripClubRooms = [
  { id: STRIP_CLUB_ROOM_IDS[0], name: "VIP-зал 18+", description: "Отдельный тихий зал со столиками; выход ведёт в основной зал." },
  { id: STRIP_CLUB_ROOM_IDS[1], name: "Приватная комната 18+", private: true, description: "Закрытая комната. Виден только подтверждённый гость, который действительно находится здесь; выход ведёт в основной зал." },
  { id: STRIP_CLUB_ROOM_IDS[2], name: "Туалет клуба 18+", description: "Общая зона у умывальников: здесь можно случайно встретить знакомого. В закрытую кабинку нельзя войти без отдельного согласованного приглашения." },
];
export const isStripClubArea = id => id === "stripclub" || STRIP_CLUB_ROOM_IDS.includes(id);

// A lightweight city layer. It does not generate dialogue, simulate private
// encounters, or write to the story, relationship or memory tables.
export const CITY_LOCATIONS = Object.freeze(attachCityZones([
  { id: "home", name: "Дом", private:true, links: ["residential"] },
  { id: "residential", name: "Жилой район", links: ["home", "park", "center"] },
  { id: "park", name: "Городской парк", links: ["residential", "waterfront"] },
  { id: "center", name: "Центр города", links: ["residential", "cafe", "office", "mall", "restaurant", "waterfront", "nightclub", "cityhall", "bank", "stripclub"] },
  { id: "cafe", name: "Кафе", links: ["center"] },
  { id: "office", name: "Деловой квартал", links: ["center", HOTEL_LOBBY_ID, "modelagency","businesscenter"] },
  { id: "businesscenter", name: "Бизнес-центр", links: ["office","businesscenteroffice"],
    description:"Действующий бизнес-центр в деловом квартале. Из лобби можно пройти в кабинет Макса." },
  { id: "businesscenteroffice", name: "Кабинет Макса", parent:"businesscenter", links:["businesscenter"],
    description:"Закреплённое рабочее место Макса." },
  { id: "modelagency", name: "Модельное агентство «Линия»", links: ["office","modelagencystudio"],
    description:"Готовое модельное агентство. Здесь проходят кастинги, рабочие встречи и съёмки." },
  { id: "modelagencystudio", name: "Студия агентства «Линия»", parent:"modelagency", links:["modelagency"],
    description:"Примерочные, подиум и съёмочная зона." },
  { id: HOTEL_LOBBY_ID, name: "Гостиница · лобби", links: ["office", HOTEL_ROOM_ID], description: "Вход из делового квартала. Закрытый номер отмечен в гостинице; бронирование пока недоступно." },
  { id: HOTEL_ROOM_ID, name: "Гостиничный номер", parent: HOTEL_LOBBY_ID, private: true, links: [HOTEL_LOBBY_ID],
    description: "Отдельный номер. Его наличие не означает бронирования, встречи или чьего-либо присутствия." },
  { id: "mall", name: "Торговый центр", links: ["center", "gym"] },
  { id: "gym", name: "Тренажёрный зал (ТЦ)", links: ["mall", "reception", "gymlounge"], description: "Тренировочная зона. В клубе есть стойка регистрации, зона отдыха, раздевалки и душевые для посетителей." },
  { id: "reception", name: "Ресепшен фитнес-клуба", links: ["gym"] },
  { id: "gymlounge", name: "Зона отдыха фитнес-клуба", links: ["gym"] },
  { id: "restaurant", name: "Ресторан", links: ["center"] },
  { id: "waterfront", name: "Набережная", links: ["park", "center"] },
  { id: "cityhall", name: "Мэрия", links: ["center"], description: "Городская приёмная и информационная стойка. Здесь можно встретиться и обсудить дела города." },
  { id: "bank", name: "Банк", links: ["center"], description: "Отделение игрового банка: счета и операции с городской валютой. Не настоящий банк." },
  { id: "stripclub", name: "Стрип-клуб 18+", links: ["center", ...stripClubHallDoors], adultOnly: true, description: "Отдельное вечернее заведение для взрослых, не ночной клуб. Вход с 22:00 до 06:00 по времени города; выход доступен всегда." },
  ...stripClubRooms.map(room=>({...room,parent:"stripclub",adultOnly:true,links:room.id==="stripclubrestroom"?["stripclub",STRIP_CLUB_STALL_ID]:["stripclub"]})),
  // The physical door is bidirectional; navigation permits only egress.
  // An accepted two-party room access workflow must be separate from move.
  { id: STRIP_CLUB_STALL_ID, name: "Закрытая кабинка", parent: "stripclub", private: true, adultOnly: true,
    links: ["stripclubrestroom"], description: "Закрытая зона. Через общую карту войти нельзя. Выход ведёт в зону у умывальников." },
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
    neighbors: location.links.map(getCityLocation).filter(next=>validateCityMove(location.id,next.id,now)),
    clock: formatCityClock(now),
  };
}

// The adults-only venue has its own identity and does not inherit the
// nightclub's interior, guest effects, or private rooms.
export function isStripClubOpen(cityNow) {
  const hour = cityNow instanceof Date ? cityNow.getUTCHours() : NaN;
  return Number.isFinite(hour) && (hour >= 22 || hour < 6);
}

export function validateCityMove(currentId, destinationId, now = new Date()) {
  const current = getCityLocation(currentId);
  const destination = getCityLocation(destinationId);
  if (!current || !destination || !current.links.includes(destination.id)) {
    return null;
  }
  if(isNegotiatedCityRoom(destination.id))return null;
  if(isStripClubArea(destination.id) && !isStripClubOpen(now) &&
    !(stripClubHallDoors.includes(current.id) && destination.id === "stripclub") &&
    !(current.id === STRIP_CLUB_STALL_ID && destination.id === "stripclubrestroom"))return null;
  if(isClubRoom(destination.id)&&!canEnterClubRoom(current.id,destination.id,now))return null;
  return destination;
}

export const isSharedHomeLocation = id => id === "home" || getCityLocation(id)?.parent === "home";

export const isSharedHomeEntrance = id => id === "home" || id === "homehall";

function resolveDirectCityMove(from, requestedId, now) {
  const destination = getCityLocation(requestedId === "home" ? "homehall" : requestedId);
  if (!destination || destination.id === from) return null;
  const visited = new Set([from]);
  const queue = [from];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    for (const id of getCityLocation(current)?.links || []) {
      if (visited.has(id) || !validateCityMove(current, id, now)) continue;
      if (id === destination.id) return destination;
      visited.add(id);
      queue.push(id);
    }
  }
  return null;
}

export function createCityNavigation({ db, resolveWorldId, runExclusive, now = () => new Date(), cityNow = async () => now(), canMove = async () => true }) {
  if ([db, resolveWorldId, runExclusive, now].some(fn => typeof fn !== "function")) {
    throw new TypeError("City navigation requires storage, world scope and lock");
  }

  async function getState(worldId) {
    const rows = await db("bot_city_positions", {
      world_id: "eq." + worldId, select: "world_id,location_id", limit: "1",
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

  // Display-only snapshot: resolve the authorized world once, and use one
  // clock snapshot for both route labels and the rest of the map projection.
  // Moves must continue to resolve and validate fresh state under their lock.
  async function viewSnapshot(chatId, loadSnapshot, snapshotTime) {
    if (typeof loadSnapshot !== "function" || typeof snapshotTime !== "function") {
      throw new TypeError("City view snapshot requires readers");
    }
    const worldId = await scope(chatId);
    const [position, snapshot] = await Promise.all([getState(worldId), loadSnapshot(worldId)]);
    return { worldId, view: cityView(position, snapshotTime(snapshot)), snapshot };
  }

  async function move(chatId, destinationId, { directFrom = null, stepOnly = false } = {}) {
    const worldId = await scope(chatId);
    return runExclusive(worldId, async () => {
      const current = await getState(worldId);
      const time=await cityNow(worldId);
      const destination = directFrom === null
        ? validateCityMove(current.location_id, destinationId, time)
        : current.location_id !== directFrom ? null
          : stepOnly ? validateCityMove(directFrom,destinationId,time) : resolveDirectCityMove(directFrom,destinationId,time);
      if (!destination || !(await canMove(worldId))) return { moved: false, ...cityView(current,time) };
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

  return { view, viewSnapshot, move };
}

// IDs already on the map are preserved. Outdoor subareas have a zone ID,
 // not an invented room/building ID. Nightclub corridors keep their root.
const outdoorCityPlaces=new Set(["residential","park","center","waterfront"]);
export function cityPlaceIdentity(id) {
  const location=getCityLocation(id);
  if(!location)return null;
  const parentOf=place=>getCityLocation(place.parent||(["reception","gymlounge"].includes(place.id)?"gym":
    place.id!=="nightclub"&&isClubRoom(place.id)?"nightclub":null));
  const parent=parentOf(location);
  const seen=new Set([location.id]);
  let root=location;
  for(let up=parentOf(root);up&&!seen.has(up.id);up=parentOf(root)){
    seen.add(up.id);root=up;
  }
  const buildingId=outdoorCityPlaces.has(root.id)?null:root.id;
  return {locationId:location.id,locationName:location.name,
    parentLocationId:parent?.id||null,parentLocationName:parent?.name||null,
    buildingId,roomId:buildingId&&location.id!==buildingId?location.id:null,
    areaId:buildingId?null:location.id};
}

export function cityPlaceDisplayName(id) {
  const place=cityPlaceIdentity(id);
  return place?[place.parentLocationName,place.locationName].filter(Boolean).join(" / "):null;
}
