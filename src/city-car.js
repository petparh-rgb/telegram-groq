import { randomUUID } from "node:crypto";
import { CITY_LOCATIONS, getCityLocation } from "./city-navigation.js";
import { CITY_CLOCK_RATE } from "./city-clock.js";
import { isClubRoom, isNightClubOpen } from "./night-club.js";

const ROADS = {
  home: ["residential"],
  residential: ["home", "park", "center"],
  park: ["residential", "waterfront"],
  waterfront: ["park", "center"],
  center: ["residential", "waterfront", "cafe", "office", "mall", "restaurant", "nightclub"],
  cafe: ["center"], office: ["center"], mall: ["center"], restaurant: ["center"], nightclub: ["center"],
};
const PARKING = { residential: "resparking", center: "centerparking", mall: "mallparking" };
const CITY_MINUTES_PER_EDGE = 4;
const isOccupied = car => car.status !== "parked";

function addressFor(location) {
  if (isClubRoom(location.id)) return "nightclub";
  const address = location.parent || location.id;
  return ["gym", "reception", "gymlounge"].includes(address) ? "mall" : address;
}

export function planCityDrive(fromId, destinationId, cityNow = new Date()) {
  const from = getCityLocation(fromId), destination = getCityLocation(destinationId);
  if (!from || !destination) return null;
  const start = addressFor(from), end = addressFor(destination);
  if (!Object.hasOwn(ROADS, start) || !Object.hasOwn(ROADS, end) || start === end) return null;
  const queue = [[start]], visited = new Set([start]);
  for (const route of queue) {
    const current = route.at(-1);
    if (current === end) {
      const cityMinutes = (route.length - 1) * CITY_MINUTES_PER_EDGE;
      const arrival = new Date(cityNow.getTime() + cityMinutes * 60_000);
      if (end === "nightclub" && !isNightClubOpen(arrival)) return null;
      return { destinationId, parkingId: PARKING[end] || end, cityMinutes };
    }
    for (const next of ROADS[current]) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push([...route, next]);
      }
    }
  }
  return null;
}

export function createCityCar({ db, runExclusive, loadContext, now = Date.now, newTripId = randomUUID }) {
  async function read(worldId) {
    const rows = await db("bot_city_cars", { world_id: "eq." + worldId, select: "*", limit: "1" });
    if (!Array.isArray(rows) || (rows.length && rows[0].world_id !== worldId)) throw new Error("Unconfirmed city car");
    return rows[0] || { world_id: worldId, parking_id: "home", status: "parked", revision: 0 };
  }

  async function reconcile(worldId, car) {
    if (car.status !== "driving" || Date.parse(car.arrives_at) > now()) return car;
    const saved = await db("rpc/arrive_city_car", {}, "POST", { p_world_id: worldId, p_trip_id: car.trip_id });
    if (saved?.world_id !== worldId || !(saved.status === "parked" || (saved.status === "arrived" && saved.trip_id === car.trip_id))) {
      throw new Error("Unconfirmed city car arrival");
    }
    return saved;
  }

  async function save(car, changes) {
    const payload = { ...changes, revision: car.revision + 1 };
    const rows = car.revision
      ? await db("bot_city_cars", { world_id: "eq." + car.world_id, revision: "eq." + car.revision }, "PATCH", payload)
      : await db("bot_city_cars", {}, "POST", { world_id: car.world_id, parking_id: car.parking_id, ...payload });
    if (!Array.isArray(rows) || rows[0]?.revision !== payload.revision) throw new Error("City car state changed");
    return rows[0];
  }

  function project(car, context) {
    const routes = car.status === "seated" && !context.blocked
      ? CITY_LOCATIONS.map(location => planCityDrive(car.parking_id, location.id, context.cityNow)).filter(Boolean)
      : [];
    return {
      status: car.status, revision: car.revision, parkingId: car.parking_id,
      destinationId: car.destination_id || null, arrivalParkingId: car.arrival_parking_id || null,
      arrivesAt: car.arrives_at || null, startedAt: car.started_at || null,
      canSeat: car.status === "parked" && !context.blocked && context.locationId === car.parking_id,
      routes,
    };
  }

  async function handle(worldId, action = null, expectedRevision = null, destinationId = null, chatId = null) {
    return runExclusive(worldId, async () => {
      let car = await reconcile(worldId, await read(worldId));
      const context = await loadContext(worldId, chatId);
      if (!action) return { ok: true, car: project(car, context) };
      if (car.revision !== expectedRevision) return { ok: false, code: "changed", car: project(car, context) };

      let changes;
      if (action === "exit" && ["seated", "arrived"].includes(car.status)) {
        changes = { status: "parked", trip_id: null, destination_id: null, arrival_parking_id: null,
          arrives_at: null, started_at: null };
      } else if (context.blocked) {
        return { ok: false, code: "blocked", car: project(car, context) };
      } else if (action === "seat" && car.status === "parked" && context.locationId === car.parking_id) {
        changes = { status: "seated" };
      } else if (action === "drive" && car.status === "seated" && context.locationId === car.parking_id) {
        const route = planCityDrive(car.parking_id, destinationId, context.cityNow);
        if (!route) return { ok: false, code: "route_unavailable", car: project(car, context) };
        const startedAt = now();
        const rate = context.rate === CITY_CLOCK_RATE ? CITY_CLOCK_RATE : 1;
        changes = {
          status: "driving", trip_id: newTripId(), destination_id: destinationId,
          arrival_parking_id: route.parkingId, started_at: new Date(startedAt).toISOString(),
          arrives_at: new Date(startedAt + route.cityMinutes * 60_000 / rate).toISOString(),
        };
      } else {
        return { ok: false, code: "unavailable", car: project(car, context) };
      }
      car = await save(car, changes);
      return { ok: true, car: project(car, context) };
    });
  }

  return { handle, isOccupied: async worldId => isOccupied(await read(worldId)) };
}
