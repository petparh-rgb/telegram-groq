import test from "node:test";
import assert from "node:assert/strict";
import { createCityClock } from "../src/city-clock.js";
import { getCityLocation } from "../src/city-navigation.js";
import { idleCitySceneDeparture } from "../src/city-idle-scene.js";

const start = Date.parse("2026-12-07T08:00:00Z");
const sofia = { id: "s", name: "София", age: 30 };
const base = {
  story: { title: "Разговор дома — София", scene: "Локация: общий дом Макса и Софии. Они находятся дома одновременно." },
  current: getCityLocation("homehall"),
  participants: [sofia],
  clock: createCityClock(start, Date.parse("2026-12-07T09:00:00Z")),
  lastActivity: start,
  lastViewed: start,
};

test("an idle home scene ends when Sofia's next obligation takes her elsewhere", () => {
  assert.equal(idleCitySceneDeparture({ ...base, now: start + 14 * 60_000 }), null);
  const now = start + 15 * 60_000;
  assert.equal(idleCitySceneDeparture({ ...base, now }), sofia);
  assert.equal(idleCitySceneDeparture({ ...base, now, lastViewed: now - 60_000 }), null);
  assert.equal(idleCitySceneDeparture({ ...base, now, lastActivity: now - 60_000 }), null);
});

test("inactivity cannot terminate a custom, relocated or unscoped story", () => {
  const request = { ...base, now: start + 16 * 60_000 };
  assert.equal(idleCitySceneDeparture({ ...request, story: { ...base.story, title: "Моя история" } }), null);
  assert.equal(idleCitySceneDeparture({ ...request, current: getCityLocation("gym") }), null);
  assert.equal(idleCitySceneDeparture({ ...request, participants: [] }), null);
  assert.equal(idleCitySceneDeparture({ ...request, clock: null }), null);
});
