import test from "node:test";
import assert from "node:assert/strict";
import { CITY_LOCATIONS } from "../src/city-navigation.js";
import { createCityCar, planCityDrive } from "../src/city-car.js";

test("addresses resolve to reachable parking without entering internal or private rooms", () => {
  const day = new Date("2026-12-06T12:00:00Z");
  const night = new Date("2026-12-06T22:00:00Z");
  assert.deepEqual(planCityDrive("home", "gymweights", day), {
    destinationId: "gymweights", parkingId: "mallparking", cityMinutes: 12,
  });
  assert.equal(planCityDrive("mallparking", "homebathroom", day).parkingId, "home");
  assert.equal(planCityDrive("home", "clubstallone", day), null);
  assert.equal(planCityDrive("home", "clubstallone", night).parkingId, "nightclub");
  assert.equal(planCityDrive("mallparking", "gym", day), null);
  assert.equal(planCityDrive("home", "unknown", day), null);
  for (const location of CITY_LOCATIONS) {
    if (location.id === "home" || location.parent === "home") continue;
    assert.ok(planCityDrive("home", location.id, night), location.id);
  }
});

test("car remains parked until an authorized trip and survives replay and restart", async () => {
  let time = Date.parse("2026-12-06T12:00:00Z");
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
    loadContext: async world => ({ blocked, rate: 4, cityNow: new Date(time), locationId: positions.get(world) }),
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
  const responses = await Promise.all([
    car.handle("world", "drive", 1, "gym"),
    car.handle("world", "drive", 1, "cafe"),
  ]);
  assert.equal(responses.filter(result => result.ok).length, 1);
  assert.equal(positions.get("world"), "home");
  assert.equal(await car.isOccupied("world"), true);
  assert.equal((await makeCar().handle("world")).car.status, "driving");
  time += 3 * 60_000;
  const restarted = makeCar();
  assert.equal((await restarted.handle("world")).car.status, "arrived");
  assert.equal((await restarted.handle("world")).car.parkingId, "mallparking");
  assert.equal(completions, 1);
  assert.equal(positions.get("world"), "mallparking");
  assert.equal(positions.get("other"), "park");
  assert.equal((await restarted.handle("world", "exit", 3)).car.status, "parked");
  assert.equal(await restarted.isOccupied("world"), false);
  positions.set("world", "gym");
  assert.equal((await restarted.handle("world", "seat", 4)).code, "unavailable");
});
