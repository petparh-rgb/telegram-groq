// Keep the full roster for validation and shared plans; prioritize residents
// with the oldest confirmed individual update without inventing attendance.
export function prioritizeWorldResidents(characters, previous, occupiedIds = [], limit = 6) {
  const occupied = new Set(occupiedIds.map(String));
  const seen = new Set();
  return characters.filter(character => {
    const id = String(character?.id || "");
    if (!id || occupied.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  }).map(character => {
    const id = String(character.id);
    const time = Date.parse(previous?.[id]?.last_background_update_at || "");
    return { id, time: Number.isFinite(time) ? time : -Infinity };
  }).sort((a,b) => a.time === b.time ? a.id.localeCompare(b.id) : a.time - b.time)
    .slice(0, Math.max(0, Math.min(6, Number.isInteger(limit) ? limit : 6))).map(row => row.id);
}

// Coalesce adjacent identical hourly forecasts without bridging free hours.
// UTC ISO endpoints are exclusive; a forecast never records attendance.
export function compactRoutineForecast(character, cityNow, getRoutine) {
  const start = Math.floor(cityNow / 3600000) * 3600000;
  const intervals = [];
  for (let i = 1; i <= 24; i++) {
    const at = start + i * 3600000;
    const routine = getRoutine(character, new Date(at));
    const activity = routine?.activity || "Неизвестно";
    const location = routine?.locationId === "nightclub" ? "nightclub" : null;
    if (!location && ["Свободное время", "Вне общественных локаций", "Неизвестно"].includes(activity)) continue;
    const from = new Date(at).toISOString();
    const to = new Date(at + 3600000).toISOString();
    const prior = intervals.at(-1);
    if (prior && prior.until === from && prior.activity === activity && (prior.optional_location || null) === location) {
      prior.until = to;
    } else {
      intervals.push({ from, until: to, activity, ...(location ? {optional_location: location} : {}) });
    }
  }
  return { id: String(character.id), intervals };
}

export function nextResidentBackgroundCheckpoint(previous, update, now, occupied = false) {
  if (occupied || !update || typeof update !== "object") return previous?.last_background_update_at || null;
  const substantive = ["current_activity", "current_mood", "current_goal", "location"]
    .some(field => typeof update[field] === "string" && update[field].trim());
  return substantive ? now : previous?.last_background_update_at || null;
}
