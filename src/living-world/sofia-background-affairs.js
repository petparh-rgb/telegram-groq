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
  
  // Fixed regular lovers: Роман (тренер), Артём, Дмитрий, Влад
  let regular = data.regular || [];
  if (!regular.length) {
    const names = ["Роман", "Артём", "Дмитрий", "Влад"];
    const found = (roster || []).filter(p => {
      const name = String(p?.name ?? "").trim();
      return names.some(n => name.toLocaleLowerCase("ru-RU").includes(n.toLocaleLowerCase("ru-RU")));
    });
    regular = found.map(p => ({
      id: p.id,
      name: p.name,
      role: /роман/i.test(p.name) ? "trainer" : /артём/i.test(p.name) ? "lover" : /дмитрий/i.test(p.name) ? "staff" : "lover"
    })).slice(0, 4);
  }
  
  const gap = (0.5 + (parseInt(digest(worldId, data.lastAt).slice(0, 4), 16) % 2) * 0.5) * DAY;
  if (cityMs - data.lastAt < gap) return { ...world, [field]: { ...data, regular } };
  
  // Cooldown: don't repeat the same partner within 12 hours
  const recentPartners = new Set((data.affairs || []).filter(a => cityMs - a.at < 12 * H).map(a => a.partnerId));
  
  // 75% regular lover (trainer more often), 25% random other guy
  const useRegular = parseInt(digest(worldId, cityMs, "type").slice(0, 4), 16) % 10 < 8;
  let partner;
  if (useRegular && regular.length) {
    const trainer = regular.find(r => r.role === "trainer");
    // Trainer gets picked more often
    const pool = trainer && parseInt(digest(worldId, cityMs, "trainer").slice(0, 4), 16) % 3 === 0
      ? [trainer, trainer, ...regular]
      : regular;
    const available = pool.filter(p => !recentPartners.has(p.id));
    partner = pick(available.length ? available : pool, digest(worldId, cityMs));
  } else {
    const others = (roster || []).filter(p => {
      const age = String(p?.age ?? "").trim();
      const name = String(p?.name ?? "").trim();
      return p?.id && /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 50 &&
        /муж|male|м/i.test(String(p?.gender ?? "")) && !/^макс/i.test(name) &&
        !regular.some(r => r.id === p.id);
    });
    if (others.length) partner = pick(others, digest(worldId, cityMs, "casual"));
    else if (regular.length) partner = pick(regular, digest(worldId, cityMs));
  }
  if (!partner) return world;
  
  const isCasual = !regular.some(r => r.id === partner.id);
  const hour = Math.floor(cityMs / H) % 24;
  const isNight = hour >= 22 || hour < 4;
  const places = {
    trainer: ["в раздевалке после тренировки", "в зале, когда все ушли", "в душе после зала"],
    staff: ["в офисе после работы", "у него дома", "в машине после работы"],
    lover: ["в отеле", "у него дома", "в машине", "на балконе", "в ванной"]
  };
  let place, special = "";
  if (isNight && parseInt(digest(worldId, cityMs, "night").slice(0, 4), 16) % 3 === 0) {
    const acts = [
      { place: "в туалете клуба", special: "oral", sofia: "В клубе в туалете мне дали в рот", brag: "в туалете клуба твоя София мне в рот дала" },
      { place: "в туалете клуба", special: "fuck", sofia: "В клубе в туалете меня выебали", brag: "в туалете клуба выебал твою Софию" },
      { place: "в vip клуба", special: "fuck", sofia: "В vip клуба меня выебали", brag: "в vip выебал твою Софию" },
      { place: "на танцполе", special: "finger", sofia: "На танцполе меня пальцами довели", brag: "на танцполе пальцами довёл твою Софию" },
      { place: "в кабинке туалета", special: "kneel", sofia: "В кабинке на коленях стояла", brag: "в кабинке твоя София на коленях мне отсосала" },
      { place: "на танцполе", special: "grind", sofia: "На танцполе меня прижали и трахали сквозь платье", brag: "на танцполе прижал и трахал твою Софию сквозь платье" }
    ];
    const act = pick(acts, digest(worldId, cityMs, "act"));
    place = act.place;
    special = act;
  } else if (isCasual) {
    place = pick(["в отеле", "у него дома", "в машине", "в клубе"], digest(worldId, cityMs, "place"));
  } else {
    place = pick(places[partner.role] || places.lover, digest(worldId, cityMs, "place"));
  }
  const key = `affair:${digest(worldId, cityMs, partner.id)}`;
  
  const trainerLines = [
    "После тренировки тренер меня выебал в раздевалке. Ещё и в рот дал.",
    "Роман после зала меня в раздевалке выебал. На коленях стояла.",
    "Тренер сегодня жёстко меня оттрахал после тренировки.",
    "В раздевалке после зала... Роман меня выебал и кончил в рот."
  ];
  const dmitryLines = [
    "Дмитрий после работы меня выебал в офисе. На столе.",
    "Врач меня осмотрел... и не только. Дмитрий меня трахнул.",
    "Дмитрий приехал ко мне и выебал в спальне."
  ];
  const vladLines = [
    "Влад после суда меня выебал в машине.",
    "Юрист меня уговорил... Влад меня трахнул у него дома.",
    "Влад меня выебал в отеле. Жёстко."
  ];
  const sofiaText = special
    ? `Макс... ${special.sofia}. ${partner.name}.`
    : partner.role === "trainer"
    ? `Макс... ${pick(trainerLines, digest(worldId, cityMs, "trainer-text"))}`
    : /дмитрий/i.test(partner.name)
    ? `Макс... ${pick(dmitryLines, digest(worldId, cityMs, "dmitry-text"))}`
    : /влад/i.test(partner.name)
    ? `Макс... ${pick(vladLines, digest(worldId, cityMs, "vlad-text"))}`
    : `Макс, мне нужно кое-что рассказать... Я только что была с ${partner.name} ${place}.`;
  
  const bragText = special
    ? `${partner.name} звонит Максу: "${special.brag}. Она была в восторге."`
    : partner.role === "trainer"
    ? `${partner.name} звонит Максу: "После тренировки выебал твою Софию в раздевалке и дал ей в рот. Она сама просила."`
    : `${partner.name} звонит Максу: "Только что выебал твою Софию ${place}. Она была в восторге."`;
  
  let next = enqueueSofiaPhoneUpdate({
    world,
    worldId,
    key: `confidence:${key.slice(0, 24)}`,
    cityMs,
    text: sofiaText
  });
  
  next = enqueueSofiaPhoneUpdate({
    world: next,
    worldId,
    key: `confidence:${digest(worldId, cityMs, partner.id, "brag").slice(0, 24)}`,
    cityMs: cityMs + 15 * 60_000,
    text: bragText
  });
  
  const affairs = [...(data.affairs || []), { id: key, partnerId: partner.id, partnerName: partner.name, role: partner.role, place, at: cityMs }].slice(-16);
  
  return {
    ...next,
    [field]: { worldId, lastAt: cityMs, regular, affairs }
  };
}


export function formatSofiaAffairsMemory({ world, worldId, actorId, cityMs }) {
  if (actorId !== citySofiaId) return "";
  const data = world?.city_sofia_background_affairs;
  if (!data || data.worldId !== worldId || !Array.isArray(data.affairs)) return "";
  const recent = data.affairs.filter(a => cityMs - a.at < 7 * DAY).slice(-8);
  if (!recent.length) return "";
  return "Недавние связи Софии: " + recent.map(a => 
    `${a.partnerName} (${a.role}) ${a.place}`
  ).join("; ") + ".";
}
