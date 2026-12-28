import { createHash } from "node:crypto";
import { citySofiaId } from "../city-sofia-wardrobe.js";
import { enqueueSofiaPhoneUpdate } from "./sofia-phone-updates.js";

const H = 3600000;
const DAY = 24 * H;

function digest(...bits) {
  return createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0, 16);
}

function pick(arr, seed) {
  return arr[parseInt(seed.slice(0, 8), 16) % arr.length];
}

function isTrainer(person) {
  const text = (String(person?.profession ?? "") + " " + String(person?.citySchedule?.profile_key ?? "")).toLowerCase();
  return /тренер|trainer|фитнес|gym/.test(text);
}

function isStaff(person) {
  const text = (String(person?.profession ?? "") + " " + String(person?.citySchedule?.profile_key ?? "")).toLowerCase();
  return /сотрудник|менеджер|управляющ|staff|employee|manager/.test(text) || Boolean(person?.staffOriginalProfession);
}

export function advanceSofiaBackgroundAffairs({ world, worldId, roster, cityMs }) {
  if (!world || !worldId || !Number.isSafeInteger(cityMs) || world?.city_clock?.paused === true) return world;
  
  const field = "city_sofia_background_affairs";
  const data = world[field] || { worldId, lastAt: 0, affairs: [] };
  if (data.worldId !== worldId) return world;
  
  const gap = (1 + (parseInt(digest(worldId, data.lastAt).slice(0, 4), 16) % 2)) * DAY;
  if (cityMs - data.lastAt < gap) return world;
  
  const candidates = (roster || []).filter(p => {
    const age = String(p?.age ?? "").trim();
    return p?.id && /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 55 &&
      /муж|male|м/i.test(String(p?.gender ?? "")) && !/^макс/i.test(p?.name ?? "") &&
      (isTrainer(p) || isStaff(p));
  });
  
  if (!candidates.length) return world;
  
  // Prefer trainer
  const trainers = candidates.filter(isTrainer);
  const pool = trainers.length ? trainers : candidates;
  const partner = pick(pool, digest(worldId, cityMs));
  const place = isTrainer(partner) ? "в раздевалке после тренировки" : pick(["в офисе", "дома", "в его квартире"], digest(worldId, cityMs, "place"));
  const key = `affair:${digest(worldId, cityMs, partner.id)}`;
  
  let next = enqueueSofiaPhoneUpdate({
    world,
    worldId,
    key: `confidence:${key.slice(0, 24)}`,
    cityMs,
    text: `Макс, мне нужно кое-что рассказать... Я только что переспала с ${partner.name} ${place}.`
  });
  
  next = enqueueSofiaPhoneUpdate({
    world: next,
    worldId,
    key: `confidence:${digest(worldId, cityMs, partner.id, "brag").slice(0, 24)}`,
    cityMs: cityMs + 20 * 60_000,
    text: `${partner.name} звонит Максу: "Только что выебал твою Софию ${place}. Она была в восторге."`
  });
  
  const affairs = [...(data.affairs || []), { id: key, partnerId: partner.id, partnerName: partner.name, place, at: cityMs, role: isTrainer(partner) ? "trainer" : "staff" }].slice(-12);
  
  return {
    ...next,
    [field]: { worldId, lastAt: cityMs, affairs }
  };
}
