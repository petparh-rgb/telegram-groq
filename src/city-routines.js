import { getCityLocation } from "./city-navigation.js";

// Times are city UTC hours. Routines are defaults, not records of past events.
// Public co-location is a meeting opportunity, never proof of a conversation.
const plans = {
  "софия": { work: "center", start: 10, end: 15, after: "gym", from: 16, until: 18, days: [1, 2, 4, 6], weekend: "waterfront" },
  "роман": { work: "gym", start: 9, end: 19, after: "cafe", from: 19, until: 20, days: [1, 2, 3, 4, 5, 6], weekend: "park" },
  "алина": { work: "office", start: 10, end: 17, after: "cafe", from: 17, until: 19, weekend: "park" },
  "анна": { work: "center", start: 12, end: 16, after: "mall", from: 16, until: 18, weekend: "cafe" },
  "артем": { work: "office", start: 9, end: 18, after: "restaurant", from: 19, until: 21, weekend: "waterfront" },
  "виктория": { work: "office", start: 9, end: 17, after: "mall", from: 18, until: 19, weekend: "cafe" },
  "влад": { work: "office", start: 10, end: 18, after: "gym", from: 18, until: 20, weekend: "park" },
  "дарья": { work: "center", start: 10, end: 16, after: "waterfront", from: 16, until: 19, weekend: "park" },
  "дмитрий": { work: "office", start: 8, end: 17, after: "park", from: 18, until: 19, weekend: "restaurant" },
  "илья": { work: "office", start: 10, end: 18, after: "cafe", from: 18, until: 20, weekend: "mall" },
  "сюзи": { work: "center", start: 11, end: 15, after: "mall", from: 15, until: 17, weekend: "waterfront" },
};
const normalWorkdays = [1, 2, 3, 4, 5];
const normalize = name => String(name || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");

function isAdult(character) {
  const age = String(character?.age ?? "").trim();
  return /^\d+$/.test(age) && Number(age) >= 18;
}

export function getCityRoutine(character, now = new Date()) {
  if (!character?.id || !isAdult(character)) return null;
  const name = normalize(character.name);
  if (!name || name === "макс") return null;
  const plan = Object.hasOwn(plans, name) ? plans[name] : null;
  if (!plan) return null;
  const day = now.getUTCDay();
  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  if (!Number.isFinite(hour)) throw new TypeError("Invalid city time");
  const working = (name === "роман" ? plan.days : normalWorkdays).includes(day);
  let locationId = null, activity = "Вне общественных локаций";
  if (name === "софия" && plan.days.includes(day) && hour >= plan.from && hour < plan.until) {
    locationId = "gym"; activity = "Тренировка";
  } else if (working && hour >= plan.start && hour < plan.end) {
    locationId = plan.work;
    activity = name === "роман" ? "Работа в зале" : ["анна", "сюзи"].includes(name) ? "Личные дела" : "Рабочие дела";
  } else if (working && name !== "софия" && hour >= plan.from && hour < plan.until) {
    locationId = plan.after; activity = "Свободное время";
  } else if (!working && hour >= 12 && hour < 15) {
    locationId = plan.weekend; activity = "Свободное время";
  }
  return { characterId: String(character.id), name: String(character.name), locationId, activity };
}

export function getCityVisitors(characters, locationId, now = new Date()) {
  if (!getCityLocation(locationId) || locationId === "home") return [];
  const unique = new Map();
  for (const character of characters || []) {
    const routine = getCityRoutine(character, now);
    if (routine?.locationId === locationId) unique.set(routine.characterId, routine);
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
}
