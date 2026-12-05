import { getCityRoutine } from "./city-routines.js";
import { getCityLocation } from "./city-navigation.js";

// A calendar is a forecast, not an archive of events. It must not be used
// as evidence that somebody actually visited a place.
export function buildCityCalendar(characters, now = new Date(), storyState = {}) {
  const start = now.getTime();
  if (!Number.isFinite(start)) throw new TypeError("Invalid calendar time");
  const occupied = new Set((storyState.occupiedIds || []).map(String));
  if (storyState.uncertain || (storyState.active && !occupied.size)) return [];
  const output = [];
  const seen = new Set();
  for (const character of characters || []) {
    const id = String(character?.id || "");
    if (!id || occupied.has(id) || seen.has(id)) continue;
    seen.add(id);
    let current = null;
    // The existing schedules change only at whole UTC hours.
    const end = start + 24 * 60 * 60 * 1000;
    for (let t = start; t <= end; t = Math.min(end, Math.floor(t / 3600000 + 1) * 3600000)) {
      const routine = t === end ? null : getCityRoutine(character, new Date(t));
      const location = getCityLocation(routine?.locationId);
      const key = location && location.id !== "home" ? location.id + "|" + routine.activity : "";
      if (current && current.key !== key) {
        output.push({ ...current.entry, endsAt: new Date(t).toISOString() });
        current = null;
      }
      if (!current && key) current = { key, entry: {
        characterId: id, name: String(character.name), locationName: location.name,
        activity: routine.activity, startsAt: new Date(t).toISOString(),
      } };
      if (t === end) break;
    }
  }
  return output.sort((a,b) => a.startsAt.localeCompare(b.startsAt) || a.name.localeCompare(b.name, "ru"));
}

export async function readWorldSimulationStatus(db, worldId) {
  if (!worldId) throw new Error("Missing world scope");
  const rows = await db("bot_world_states", {
    world_id: "eq." + String(worldId),
    select: "world_id,last_simulated_at",
    limit: "1",
  });
  if (!Array.isArray(rows)) throw new Error("Invalid world status");
  const row = rows.find(item => String(item.world_id) === String(worldId));
  const timestamp = row?.last_simulated_at;
  return timestamp && Number.isFinite(Date.parse(timestamp)) ? timestamp : null;
}
