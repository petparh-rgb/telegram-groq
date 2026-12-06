import { randomUUID } from "node:crypto";
const PARKING = {
  home: "home",
  residential: "resparking",
  park: "park",
  center: "centerparking",
  office: "office",
  mall: "mallparking",
  waterfront: "waterfront",
};
const isOccupied = car => car.status !== "parked";
const PARKED_TRIP = {
  status: "parked", trip_id: null, destination_id: null, arrival_parking_id: null,
  arrives_at: null, started_at: null,
};

export function planCityDrive(fromId, destinationId) {
  if (!Object.hasOwn(PARKING, destinationId)) return null;
  const parkingId = PARKING[destinationId];
  return fromId === parkingId ? null : { destinationId, parkingId };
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
      ? Object.keys(PARKING).map(id => planCityDrive(car.parking_id, id)).filter(Boolean)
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
        changes = PARKED_TRIP;
      } else if (context.blocked) {
        return { ok: false, code: "blocked", car: project(car, context) };
      } else if (action === "seat" && car.status === "parked" && context.locationId === car.parking_id) {
        changes = { status: "seated" };
      } else if (action === "drive" && car.status === "seated" && context.locationId === car.parking_id) {
        const route = planCityDrive(car.parking_id, destinationId);
        if (!route) return { ok: false, code: "route_unavailable", car: project(car, context) };
        const arrivedAt = now();
        car = await save(car, {
          status: "driving", trip_id: newTripId(), destination_id: route.destinationId,
          arrival_parking_id: route.parkingId,
          // The existing trip constraint requires start < arrival.
          started_at: new Date(arrivedAt - 1).toISOString(),
          arrives_at: new Date(arrivedAt).toISOString(),
        });
        car = await reconcile(worldId, car);
        if (car.status !== "arrived") {
          return { ok: false, code: "changed", car: project(car, context) };
        }
        car = await save(car, PARKED_TRIP);
        return { ok: true, car: project(car, context) };
      } else {
        return { ok: false, code: "unavailable", car: project(car, context) };
      }
      car = await save(car, changes);
      return { ok: true, car: project(car, context) };
    });
  }

  return { handle, isOccupied: async worldId => isOccupied(await read(worldId)) };
}
