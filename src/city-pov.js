import { getCityLocation } from "./city-navigation.js";

const MAX_OBSERVATION_AGE_MS = 5 * 60_000;
const CHARACTER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Evidence must come from a server-side observation source. City schedules,
// modeled locations and shared plans never enter this projection.
export function projectCityPov(state, now = Date.now()) {
  const location = getCityLocation(state.view?.location?.id);
  if (!location || location.private || state.paused || state.storyActive
    || state.callActive || state.wizardActive || state.cityTime?.pending) {
    return { status: "unavailable", observations: [] };
  }
  const inGym = location.id === "gym" || location.parent === "gym"
    || location.id === "reception" || location.id === "gymlounge";
  const updatedAt = state.view.positionUpdatedAt;
  const arrivedAt = typeof updatedAt === "string" ? Date.parse(updatedAt) : NaN;
  if (!inGym || !state.povWorldId || !Number.isFinite(arrivedAt)
    || !Number.isFinite(now) || !Array.isArray(state.povEvidence)) {
    return { status: "unknown", observations: [] };
  }

  const clockRevision = state.cityTime?.revision ?? null;
  const roster = new Map((state.characters || []).map(person => [person.characterId, person]));
  const latest = new Map();
  for (const item of state.povEvidence.slice(0, 100)) {
    if (item?.source !== "max_observation" || item.visibility !== "confirmed"
      || item.public !== true || item.occluded !== false
      || item.worldId !== state.povWorldId || item.locationId !== location.id
      || item.positionUpdatedAt !== updatedAt || item.clockRevision !== clockRevision
      || !CHARACTER_ID.test(item.characterId || "") || !roster.has(item.characterId)) continue;

    const observedAt = typeof item.observedAt === "string" ? Date.parse(item.observedAt) : NaN;
    if (!Number.isFinite(observedAt) || observedAt < arrivedAt
      || observedAt > now || now - observedAt > MAX_OBSERVATION_AGE_MS) continue;

    const lastLocation = roster.get(item.characterId).observedLocation;
    if (lastLocation && lastLocation.locationId !== location.id
      && Date.parse(lastLocation.observedAt) >= observedAt) continue;

    if (observedAt > (latest.get(item.characterId) ?? -Infinity)) {
      latest.set(item.characterId, observedAt);
    }
  }

  const observations = [...latest].sort(([a], [b]) => a.localeCompare(b))
    .map(([characterId, observedAt]) => ({ characterId, observedAt: new Date(observedAt).toISOString() }));
  return { status: observations.length ? "observed" : "unknown", observations };
}
