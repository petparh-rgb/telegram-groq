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
  const data = world[field] || { worldId, lastAt: 0, regular: [], affairs: [] };
  if (data.worldId !== worldId) return world;
  
  // Initialize regular lovers once
  let regular = data.regular || [];
  if (!regular.length) {
    const all = (roster || []).filter(p => {
      const age = String(p?.age ?? "").trim();
      return p?.id && /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 55 &&
        /муж|male|м/i.test(String(p?.gender ?? "")) && !/^макс/i.test(p?.name ?? "");
    });
    const trainers = all.filter(isTrainer);
    const staff = all.filter(isStaff);
    const others = all.filter(p => !isTrainer(p) && !isStaff(p));
    
    const pool = [
      ...trainers.map(p => ({ id: p.id, name: p.name, role: "trainer" })),
      ...staff.map(p => ({ id: p.id, name: p.name, role: "staff" })),
      ...others.map(p => ({ id: p.id, name: p.name, role: "lover" }))
    ];
    // Exactly 3 regular lovers
    regular = pool.slice(0, 3);
  }
  
  const gap = (0.5 + (parseInt(digest(worldId, data.lastAt).slice(0, 4), 16) % 2) * 0.5) * DAY;
  if (cityMs - data.lastAt < gap) return { ...world, [field]: { ...data, regular } };
  
  const partner = pick(regular, digest(worldId, cityMs));
  if (!partner) return world;
  
  const places = {
    trainer: ["в раздевалке после тренировки", "в зале, когда все ушли"],
    staff: ["в офисе после работы", "у него дома"],
    lover: ["в отеле", "у него дома", "в машине"]
  };
  const place = pick(places[partner.role] || places.lover, digest(worldId, cityMs, "place"));
  const key = `affair:${digest(worldId, cityMs, partner.id)}`;
  
  let next = enqueueSofiaPhoneUpdate({
    world,
    worldId,
    key: `confidence:${key.slice(0, 24)}`,
    cityMs,
    text: `Макс, мне нужно кое-что рассказать... Я только что была с ${partner.name} ${place}.`
  });
  
  next = enqueueSofiaPhoneUpdate({
    world: next,
    worldId,
    key: `confidence:${digest(worldId, cityMs, partner.id, "brag").slice(0, 24)}`,
    cityMs: cityMs + 15 * 60_000,
    text: `${partner.name} звонит Максу: "Только что выебал твою Софию ${place}. Она была в восторге."`
  });
  
  const affairs = [...(data.affairs || []), { id: key, partnerId: partner.id, partnerName: partner.name, role: partner.role, place, at: cityMs }].slice(-16);
  
  return {
    ...next,
    [field]: { worldId, lastAt: cityMs, regular, affairs }
  };
}
