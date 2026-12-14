import {normalizeResidentInitiative} from "./city-initiative.js";

const DAY = 86_400_000;
const MIN_MUTUAL = 65;
export const SOFIA_DRIVER_PROFILE = "sofia-personal-driver";
const role = value => String(value || "").trim().toLocaleLowerCase("ru-RU");
const isAdult = c => c?.id != null && /^\d{1,3}$/.test(String(c.age).trim()) && Number(c.age) >= 18 && Number(c.age) <= 120;
const pairKey = (a,b) => [a,b].sort().join(":");

// Give the background simulator one opening; never create a meeting or expose
// raw relationship numbers. Both characters still decide what happens.
export function chooseSofiaRomanticOpening({characters, relationships, occupiedIds, cooldowns, history, now, cooldownMs, preferDriver=false,driverMinutes=0,preferredPartnerIds=[]}) {
  if (!Number.isFinite(now) || !Number.isFinite(cooldownMs) || !Array.isArray(characters)
    || !Array.isArray(relationships) || history?.at(-1)?.endedAt === null) return null;
  const sofias = characters.filter(c => role(c?.name) === "софия");
  const sofia = sofias[0];
  const occupied = new Set(occupiedIds.map(String));
  if (sofias.length !== 1 || !isAdult(sofia) || normalizeResidentInitiative(sofia.initiative) < 7
    || occupied.has(String(sofia.id))) return null;

  const actor = String(sofia.id);
  const outgoing = new Map(), incoming = new Map();
  for (const row of relationships) {
    const from = String(row?.character_id), to = String(row?.target_character_id);
    const attraction = row?.sexual_attraction;
    if (!Number.isInteger(attraction) || attraction < 0 || attraction > 100) continue;
    if (from === actor) outgoing.set(to, attraction);
    if (to === actor) incoming.set(from, attraction);
  }

  const recent = new Map();
  for (const encounter of Array.isArray(history) ? history : []) {
    const at = Date.parse(encounter?.recordedAt);
    if (String(encounter?.sofiaId) !== actor || !Number.isFinite(at) || at > now || now - at >= DAY) continue;
    for (const person of Array.isArray(encounter.participants) ? encounter.participants : []) {
      const id = String(person.id);
      recent.set(id, Math.max(recent.get(id) ?? 0, at));
    }
  }

  const preferred = new Set(Array.isArray(preferredPartnerIds)?preferredPartnerIds:[]);
  const candidates = characters.flatMap(c => {
    const id = String(c?.id);
    if (!isAdult(c) || id === actor || role(c.name) === "макс" || occupied.has(id)) return [];
    const mutual = Math.min(outgoing.get(id) ?? 0, incoming.get(id) ?? 0);
    const contactedAt = Date.parse(cooldowns?.[pairKey(actor,id)] ?? "");
    if (mutual < MIN_MUTUAL || Number.isFinite(contactedAt) && now - contactedAt < cooldownMs) return [];
    const driver=preferDriver&&mutual>=85&&c.citySchedule?.profile_key===SOFIA_DRIVER_PROFILE;
    return [{id, preferred:preferred.has(id), rank:mutual+(driver?8+Math.min(42,Math.floor(Math.max(0,Number(driverMinutes)||0)/3)):0), recentAt:recent.get(id)??0}];
  });
  candidates.sort((a,b) => Number(b.preferred)-Number(a.preferred) || a.recentAt - b.recentAt || b.rank - a.rank || a.id.localeCompare(b.id));
  return candidates.length ? { initiator_id: actor, other_id: candidates[0].id } : null;
}
