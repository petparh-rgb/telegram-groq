import { getCityLocation } from "./city-navigation.js";
import { CITY_ZONE_GROUPS } from "./city-zones.js";
import {isNightClubOpen,isClubRoom} from "./night-club.js";
import {projectResidentRoutine} from "./city-resident-roster.js";

function savedRoutine(character,now){
  const membership=character?.residentMembership;
  if(!membership?.schedule)return null;
  return projectResidentRoutine({worldId:membership.worldId,character,membership,now});
}
function buildingFor(id){
  if(!id)return null;
  if(id==="reception"||id==="gymlounge")return "gym";
  if(isClubRoom(id))return "nightclub";
  return getCityLocation(id)?.parent||id;
}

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

// Stable daily variation for ordinary leisure only. Calendar forecasts,
// location views and meeting validation all use the same calculation.
const leisureAlternatives = Object.freeze(["park", "cafe", "mall", "waterfront", "restaurant"]);
function dailyLeisureLocation(characterId, preferred, now) {
  // Keep the preferred activity on roughly half of days. Do not change
  // a scheduled training session or working hours.
  if (!leisureAlternatives.includes(preferred)) return preferred;
  const key = String(characterId) + "|" + now.toISOString().slice(0, 10);
  let hash = 2166136261;
  for (const ch of key) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
  if (hash % 2 === 0) return preferred;
  const choices = leisureAlternatives.filter(id => id !== preferred);
  return choices[Math.floor(hash / 2) % choices.length];
}

function isAdult(character) {
  const age = String(character?.age ?? "").trim();
  return /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 120;
}

export function getCityRoutine(character, now = new Date()) {
  if (!character?.id || !isAdult(character)) return null;
  if(character.residentMembership?.schedule){
    const routine=savedRoutine(character,now);
    return routine?{...routine,locationId:buildingFor(routine.locationId)}:null;
  }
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
    locationId = dailyLeisureLocation(character.id, plan.after, now); activity = "Свободное время";
  } else if (!working && hour >= 12 && hour < 15) {
    locationId = dailyLeisureLocation(character.id, plan.weekend, now); activity = "Свободное время";
  }
  // Optional evening outing, stable for one night across midnight.
  // This is a forecast only: not proof of attendance or alcohol consumption.
  if(!locationId&&isNightClubOpen(now)&&(hour>=22||hour<2)){
    const night=new Date(now.getTime()-(hour<6?86400000:0));
    const key=String(character.id)+"|"+night.toISOString().slice(0,10)+"|nightclub";
    let hash=2166136261;
    for(const ch of key)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
    const chance=[5,6].includes(night.getUTCDay())?30:12;
    if(hash%100<chance){locationId="nightclub";activity="Свободное время";}
  }
  return { characterId: String(character.id), name: String(character.name), locationId, activity };
}

// Preserve the building-level routine for calendars and established plans.
 // A finer forecast chooses one public zone per hour, never a private room.
export function getCityZoneRoutine(character,now=new Date()){
  if(character?.residentMembership?.schedule){
    if(!isAdult(character))return null;
    const routine=savedRoutine(character,now);
    if(!routine?.locationId)return routine;
    const parent=buildingFor(routine.locationId);
    return parent===routine.locationId?routine:{...routine,parentLocationId:parent};
  }
  const routine=getCityRoutine(character,now);
  if(!routine?.locationId)return routine;
  let candidates=(CITY_ZONE_GROUPS[routine.locationId]||[]).filter(z=>!z.private).map(z=>z.id);
  if(routine.locationId==="nightclub"){
    candidates=["clubdance","clubbar","clublounge"];
  }else if(routine.locationId==="gym"){
    candidates=routine.activity==="Тренировка"?["gymcardio","gymweights","gymstudio"]:
      ["reception","gymweights","gymstudio","gymlounge"];
  }else if(routine.locationId==="office"&&routine.activity==="Рабочие дела"){
    candidates=["officework","officework","officework","officebreak"];
  }
  if(!candidates.length)return routine;
  const key=String(character.id)+"|"+Math.floor(now.getTime()/3600000);
  let hash=2166136261;
  for(const ch of key)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
  return {...routine,parentLocationId:routine.locationId,locationId:candidates[hash%candidates.length]};
}

export function getCityVisitors(characters, locationId, now = new Date()) {
  const location=getCityLocation(locationId);
  if(!location||location.private||locationId==="home")return [];
  const unique = new Map();
  for (const character of characters || []) {
    const routine = getCityRoutine(character, now);
    const zone=getCityZoneRoutine(character,now);
    if (routine?.locationId === locationId) unique.set(routine.characterId, routine);
    else if(zone?.locationId===locationId)unique.set(zone.characterId,zone);
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
}
