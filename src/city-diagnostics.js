import { createHmac } from "node:crypto";
import { CITY_LOCATIONS, createCityNavigation, validateCityMove } from "./city-navigation.js";
import { verifyCityInitData } from "./city-mini-auth.js";

export async function runCityDiagnostics({ readState, readJournal, readSimulationStatus }) {
  const results = [];
  async function check(name, run) {
    try {
      if (!(await run())) throw new Error("check failed");
      results.push({ name, ok: true });
    } catch {
      results.push({ name, ok: false });
    }
  }
  await check("map", () => {
    const ids = new Set(CITY_LOCATIONS.map(x => x.id));
    return ids.size === CITY_LOCATIONS.length && ids.has("home") &&
      CITY_LOCATIONS.every(x => x.links.every(y => ids.has(y) &&
        CITY_LOCATIONS.find(z => z.id === y).links.includes(x.id)));
  });
  await check("authorization", () => {
    // Synthetic identity and token only. No real credentials or Telegram session.
    const token = "diagnostic-only-token";
    const now = 1760000000000;
    const sign = id => {
      const p = new URLSearchParams({auth_date:String(now / 1000),user:JSON.stringify({id})});
      const data = [...p.entries()].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
        .map(([k,v]) => k + "=" + v).join("\n");
      const key = createHmac("sha256","WebAppData").update(token).digest();
      p.set("hash",createHmac("sha256",key).update(data).digest("hex"));
      return p.toString();
    };
    const allowed = new Set([1]);
    return verifyCityInitData(sign(1),token,allowed,now) === 1 &&
      verifyCityInitData(sign(2),token,allowed,now) === null &&
      verifyCityInitData(sign(1),token,allowed,now + 7200000) === null &&
      verifyCityInitData(sign(1) + "&user=x",token,allowed,now) === null;
  });
  await check("movement_sandbox", async () => {
    let saved = null;
    const navigation = createCityNavigation({
      db: async (table, params, method = "GET", body) => {
        if (table !== "bot_city_positions") throw new Error("unexpected table");
        if (method === "GET") return saved ? [saved] : [];
        if (method !== "POST") throw new Error("unexpected method");
        saved = {...body};
        return [saved];
      },
      resolveWorldId: async () => "diagnostic-world",
      runExclusive: async (_id, task) => task(),
    });
    const initial = await navigation.view(1);
    const rejected = await navigation.move(1,"gym");
    const moved = await navigation.move(1,"residential");
    const final = await navigation.view(1);
    return initial.location.id === "home" && !rejected.moved &&
      moved.moved && final.location.id === "residential" &&
      validateCityMove("residential","home")?.id === "home";
  });
  await check("live_city_read", async () => {
    const state = await readState();
    return CITY_LOCATIONS.some(x=>x.id===state?.view?.location?.id) &&
      Array.isArray(state.visitors) && typeof state.paused === "boolean";
  });
  await check("live_journal_read", async () => Array.isArray(await readJournal()));
  await check("live_simulation_read", async () => {
    const value = await readSimulationStatus();
    return value === null || (typeof value === "string" && Number.isFinite(Date.parse(value)));
  });
  return { ok: results.every(x => x.ok), checks: results };
}
