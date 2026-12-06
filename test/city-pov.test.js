import test from "node:test";
import assert from "node:assert/strict";
import { cityView } from "../src/city-navigation.js";
import { projectCityPov } from "../src/city-pov.js";

const worldId = "world-a";
const alice = "a0000000-0000-4000-8000-000000000001";
const bob = "b0000000-0000-4000-8000-000000000002";
const positionUpdatedAt = "2026-12-06T12:00:00.000Z";
const observedAt = "2026-12-06T12:01:00.000Z";
const now = Date.parse("2026-12-06T12:02:00Z");
const evidence = {
  source: "max_observation", visibility: "confirmed", public: true, occluded: false,
  worldId, locationId: "gymweights", positionUpdatedAt, clockRevision: 4, observedAt,
  characterId: alice,
};
const state = {
  view: cityView({ location_id: "gymweights", updated_at: positionUpdatedAt }),
  povWorldId: worldId,
  cityTime: { revision: 4, pending: false },
  characters: [
    { characterId: alice, observedLocation: { locationId: "gymweights", observedAt } },
    { characterId: bob, locationId: "gymweights", activity: "Тренировка" },
  ],
  visitors: [{ characterId: bob, activity: "Тренировка" }],
};

test("a schedule and modeled position cannot create a POV observation", () => {
  assert.deepEqual(projectCityPov(state, now), { status: "unknown", observations: [] });
  assert.deepEqual(projectCityPov({ ...state, povEvidence: [
    { ...evidence, source: "schedule" },
    { ...evidence, source: "offscreen" },
  ] }, now), { status: "unknown", observations: [] });
});

test("valid observations are scoped to one saved zone and expose only individual presence", () => {
  const simulated = { ...state, selectedId: "gymcardio", povEvidence: [
    { ...evidence, secret: "private", action: "shared_workout", imageUrl: "private.svg" },
    { ...evidence, characterId: bob, action: "shared_workout" },
    { ...evidence, characterId: bob },
  ] };
  const expected = { status: "observed", observations: [
    { characterId: alice, observedAt },
    { characterId: bob, observedAt },
  ] };
  assert.deepEqual(projectCityPov(simulated, now), expected);
  assert.deepEqual(projectCityPov(simulated, now), expected);
  assert.equal(simulated.povEvidence.length, 3);

  for (const zone of ["gym", "gymcardio", "mall"]) {
    const view = cityView({ location_id: zone, updated_at: positionUpdatedAt });
    assert.equal(projectCityPov({ ...simulated, view }, now).status, "unknown");
  }
  const reentered = cityView({ location_id: "gymweights", updated_at: "2026-12-06T12:01:30.000Z" });
  assert.equal(projectCityPov({ ...simulated, view: reentered }, now).status, "unknown");
});

test("stale, occluded, private and cross-world evidence is excluded", () => {
  for (const change of [
    { worldId: "world-b" }, { public: false }, { occluded: true }, { clockRevision: 3 },
    { visibility: "unknown" }, { observedAt: "2026-12-06T12:03:00Z" },
    { locationId: "gymchanging" }, { characterId: "c0000000-0000-4000-8000-000000000003" },
  ]) {
    assert.equal(projectCityPov({ ...state, povEvidence: [{ ...evidence, ...change }] }, now).status, "unknown");
  }
  assert.equal(projectCityPov({ ...state, povEvidence: [evidence] }, now + 5 * 60_000).status, "unknown");
  const departure = { characterId: alice, observedLocation: {
    locationId: "gymcardio", observedAt: "2026-12-06T12:01:30.000Z",
  } };
  assert.equal(projectCityPov({ ...state, characters: [departure], povEvidence: [evidence] }, now).status, "unknown");

  for (const change of [
    { storyActive: true }, { callActive: true }, { wizardActive: true },
    { cityTime: { revision: 4, pending: true } }, { view: cityView({ location_id: "gymchanging" }) },
  ]) {
    assert.deepEqual(projectCityPov({ ...state, povEvidence: [evidence], ...change }, now),
      { status: "unavailable", observations: [] });
  }
});
