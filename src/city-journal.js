import { getCityLocation, formatCityClock } from "./city-navigation.js";

export function createCityJournal({ db, resolveWorldId }) {
  if (typeof db !== "function" || typeof resolveWorldId !== "function") {
    throw new TypeError("City journal requires storage and world scope");
  }
  return async function readCityJournal(chatId) {
    const worldId = await resolveWorldId(chatId);
    if (!worldId) throw new Error("City world not registered");
    const rows = await db("bot_city_movements", {
      world_id: "eq." + String(worldId),
      select: "world_id,from_location_id,to_location_id,occurred_at",
      order: "occurred_at.desc,id.desc",
      limit: "15",
    });
    if (!Array.isArray(rows)) throw new Error("Invalid movement journal response");
    return rows.filter(row => String(row.world_id) === String(worldId)).map(row => {
      const from = getCityLocation(row.from_location_id);
      const to = getCityLocation(row.to_location_id);
      const date = new Date(row.occurred_at);
      if (!from || !to || !Number.isFinite(date.getTime())) return null;
      return formatCityClock(date) + " — " + from.name + " → " + to.name;
    }).filter(Boolean);
  };
}
