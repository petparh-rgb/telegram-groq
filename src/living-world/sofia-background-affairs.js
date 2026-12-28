import { createHash } from "node:crypto";
import { citySofiaId } from "../city-sofia-wardrobe.js";
import { enqueueSofiaPhoneUpdate } from "./sofia-phone-updates.js";

const H = 3600000;
const DAY = 24 * H;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;

const maleNames = ["Артём", "Дмитрий", "Влад", "Сергей", "Иван", "Алексей", "Никита"];
const places = ["дома", "в отеле", "в его квартире", "в спальне", "в машине"];

function digest(...bits) {
  return createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0, 16);
}

function pick(arr, seed) {
  return arr[parseInt(seed.slice(0, 8), 16) % arr.length];
}

export function advanceSofiaBackgroundAffairs({ world, worldId, roster, cityMs }) {
  if (!world || !worldId || !Number.isSafeInteger(cityMs) || world?.city_clock?.paused === true) return world;
  
  const field = "city_sofia_background_affairs";
  const data = world[field] || { worldId, lastAt: 0, affairs: [] };
  if (data.worldId !== worldId) return world;
  
  // Generate a new affair every 2-4 days of city time
  const gap = (2 + (parseInt(digest(worldId, data.lastAt).slice(0, 4), 16) % 3)) * DAY;
  if (cityMs - data.lastAt < gap) return world;
  
  const males = (roster || []).filter(p => {
    const age = String(p?.age ?? "").trim();
    return p?.id && /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 50 &&
      /муж|male|м/i.test(String(p?.gender ?? "")) && !/^макс/i.test(p?.name ?? "");
  });
  if (!males.length) return world;
  
  const partner = pick(males, digest(worldId, cityMs));
  const place = pick(places, digest(worldId, cityMs, "place"));
  const key = `affair:${digest(worldId, cityMs, partner.id)}`;
  
  const text = `София только что переспала с ${partner.name} ${place}.`;
  
  let next = enqueueSofiaPhoneUpdate({
    world,
    worldId,
    key: `confidence:${key.slice(0, 24)}`,
    cityMs,
    text: `Макс, мне нужно кое-что рассказать... Я только что была с ${partner.name} ${place}.`
  });
  
  // Also enqueue a bragging call from the partner if possible
  next = enqueueSofiaPhoneUpdate({
    world: next,
    worldId,
    key: `confidence:${digest(worldId, cityMs, partner.id, "brag").slice(0, 24)}`,
    cityMs: cityMs + 30 * 60_000,
    text: `${partner.name} звонит Максу: "Только что выебал твою Софию ${place}. Она была в восторге."`
  });
  
  const affairs = [...(data.affairs || []), { id: key, partnerId: partner.id, partnerName: partner.name, place, at: cityMs }].slice(-12);
  
  return {
    ...next,
    [field]: { worldId, lastAt: cityMs, affairs }
  };
}
