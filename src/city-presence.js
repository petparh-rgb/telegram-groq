import {hasNonpublicPositionMarker} from "./city-world-location.js";
// Keep observed location separate from a schedule prediction. Never expose
// private location names or present a forecast as a confirmed visit.
import {normalizeResidentInitiative} from "./city-initiative.js";
export function resolveCityPresence({ characterId, name, routine, observation, recentlyNonpublic = false, blocked = false, initiative, getLocation, locationAllowed = () => true }) {
  if (blocked || !characterId) return null;
  if (observation?.locationId) {
    const loc = getLocation(observation.locationId);
    if (!loc || loc.private || !locationAllowed(loc.id)) return null;
    return { characterId: String(characterId), name, locationId: loc.id,
      parentLocationId: loc.parent || null, activity: "Последняя подтверждённая позиция",
      presenceSource: "observed", observedAt: observation.observedAt,
      // Availability is a schedule hint, not an assertion of actual activity.
      initiative:normalizeResidentInitiative(initiative),
      initiativeEligible: Boolean(routine?.locationId && ["Свободное время","Личные дела"].includes(routine.activity)) };
  }
  if (recentlyNonpublic || !routine?.locationId) return null;
  const loc = getLocation(routine.locationId);
  if (!loc || loc.private || !locationAllowed(loc.id)) return null;
  return { characterId: String(characterId), name, locationId: loc.id,
    parentLocationId: routine.parentLocationId || loc.parent || null,
    activity: routine.activity, presenceSource: "schedule" };
}

// A building-level forecast can still offer an ordinary scheduled meeting.
// An observed subarea must be approached in that exact subarea.
export function presenceMatchesMeeting(presence, locationId) {
  return Boolean(presence && (presence.locationId === locationId ||
    (presence.presenceSource === "schedule" && presence.parentLocationId === locationId)));
}

export function recentNonpublicPosition(person, now) {
  if (!person) return false;
  // Durable explicit markers remain authoritative until reconciled by a writer.
  // A stale or conflicting observation is not permission to forecast a visit.
  if (hasNonpublicPositionMarker(person)) return true;
  if (person.public_location_id) return false;
  const at = Date.parse(person.last_background_update_at || "");
  const elapsed = now.getTime() - at;
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 2 * 3600000;
}
