import test from "node:test";
import assert from "node:assert/strict";
import { CITY_LOCATIONS } from "../src/city-navigation.js";
import { createCityCar, planCityDrive } from "../src/city-car.js";

test("car destinations include exterior stops and exclude building rooms and park subareas", () => {
  const destinations = ["home", "residential", "park", "center", "office", "mall", "waterfront"];
  assert.deepEqual(CITY_LOCATIONS.filter(location => planCityDrive("cafe", location.id)).map(location => location.id),
    destinations);
  assert.deepEqual(planCityDrive("home", "mall"), { destinationId: "mall", parkingId: "mallparking" });
  assert.equal(planCityDrive("mallparking", "mall"), null);
  assert.equal(planCityDrive("home", "unknown"), null);
});

test("one drive parks the car and moves the player immediately without replaying the trip", async () => {
  const time = Date.parse("2026-12-06T12:00:00Z");
  let blocked = true;
  let completions = 0;
  let pending = Promise.resolve();
  const cars = new Map(), positions = new Map([["world", "home"], ["other", "park"]]);
  const db = async (table, params, method = "GET", payload) => {
    if (table === "rpc/arrive_city_car") {
      const row = cars.get(payload.p_world_id);
      assert.equal(row.trip_id, payload.p_trip_id);
      assert.ok(Date.parse(row.arrives_at) <= time);
      positions.set(payload.p_world_id, row.arrival_parking_id);
      Object.assign(row, { status: "arrived", parking_id: row.arrival_parking_id, revision: row.revision + 1 });
      completions++;
      return { ...row };
    }
    const world = payload?.world_id || params.world_id.slice(3);
    const previous = cars.get(world);
    if (method === "GET") return previous ? [{ ...previous }] : [];
    if (method === "POST") assert.equal(previous, undefined);
    const row = { ...previous, ...payload };
    cars.set(world, row);
    return [{ ...row }];
  };
  const makeCar = () => createCityCar({
    db, now: () => time, newTripId: () => "trip-id",
    loadContext: async world => ({ blocked, locationId: positions.get(world) }),
    runExclusive: async (_world, task) => {
      const next = pending.then(task);
      pending = next.catch(() => {});
      return next;
    },
  });
  const car = makeCar();
  assert.equal((await car.handle("world", "seat", 0)).code, "blocked");
  blocked = false;
  assert.equal((await car.handle("other", "seat", 0)).code, "unavailable");
  assert.equal((await car.handle("world", "seat", 0)).car.status, "seated");
  assert.equal((await car.handle("world", "drive", 1, "gym")).code, "route_unavailable");
  assert.equal((await car.handle("world", "drive", 1, "parkalley")).code, "route_unavailable");
  const responses = await Promise.all([
    car.handle("world", "drive", 1, "mall"),
    car.handle("world", "drive", 1, "park"),
  ]);
  assert.equal(responses.filter(result => result.ok).length, 1);
  assert.equal(responses[0].car.status, "parked");
  assert.equal(responses[1].code, "changed");
  assert.equal(positions.get("world"), "mallparking");
  assert.equal(await car.isOccupied("world"), false);
  assert.equal((await makeCar().handle("world")).car.parkingId, "mallparking");
  assert.equal(completions, 1);
  assert.equal(positions.get("other"), "park");
  positions.set("world", "gym");
  assert.equal((await car.handle("world", "seat", 4)).code, "unavailable");

  // Trips stored before the update still reconcile and can be exited.
  positions.set("other", "park");
  cars.set("other", { world_id: "other", parking_id: "park", status: "driving", revision: 2,
    trip_id: "old-trip", destination_id: "cafehall", arrival_parking_id: "cafe",
    started_at: new Date(time - 5000).toISOString(), arrives_at: new Date(time - 1000).toISOString() });
  const restarted = makeCar();
  assert.equal((await restarted.handle("other")).car.status, "arrived");
  assert.equal((await restarted.handle("other", "exit", 3)).car.status, "parked");
  assert.equal(positions.get("other"), "cafe");
});
