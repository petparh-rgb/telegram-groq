import { getCityLocation, formatCityClock } from "./city-navigation.js";

export function createCityJournal({ db, resolveWorldId, loadActivity }) {
  if (typeof db !== "function" || typeof resolveWorldId !== "function") {
    throw new TypeError("City journal requires storage and world scope");
  }
  return async function readCityJournal(chatId, options = {}) {
    const limit=Number.isInteger(options.limit)?Math.max(1,Math.min(50,options.limit)):15;
    const worldId = await resolveWorldId(chatId);
    if (!worldId) throw new Error("City world not registered");
    const rows = await db("bot_city_movements", {
      world_id: "eq." + String(worldId),
      select: "world_id,from_location_id,to_location_id,occurred_at",
      order: "occurred_at.desc,id.desc",
      limit: String(limit),
    });
    if (!Array.isArray(rows)) throw new Error("Invalid movement journal response");
    const entries=rows.filter(row => String(row.world_id) === String(worldId)).map(row => {
      const from = getCityLocation(row.from_location_id);
      const to = getCityLocation(row.to_location_id);
      const date = new Date(row.occurred_at);
      if (!from || !to || !Number.isFinite(date.getTime())) return null;
      return {id:"player-"+String(row.occurred_at)+"-"+from.id+"-"+to.id,at:date.getTime(),text:formatCityClock(date) + " — " + from.name + " → " + to.name};
    }).filter(Boolean);
    if(typeof loadActivity==="function"){
      try{const activity=await loadActivity(chatId,worldId);if(Array.isArray(activity))entries.push(...activity.filter(e=>Number.isFinite(e?.at)&&typeof e.text==="string").slice(0,15));}catch{/* Optional journal must not break player movement history. */}
    }
    return entries.sort((a,b)=>b.at-a.at).slice(0,limit).map(e=>e.text);
  };
}
