// Friend affairs: Alina, Victoria, Maria, Daria also have sexual encounters
import { createHash } from "node:crypto";

const H = 3600000;
const DAY = 24 * H;

function digest(...bits) {
  return createHash("sha256").update(JSON.stringify(bits)).digest("hex").slice(0, 16);
}

function pick(arr, seed) {
  return arr[parseInt(seed.slice(0, 8), 16) % arr.length];
}

const friendNames = ["Алина", "Виктория", "Мария", "Дарья"];
const places = ["в отеле", "у него дома", "в машине", "в клубе", "в офисе"];
const lesbianPairs = [
    ["София", "Алина"],
    ["София", "Виктория"],
    ["София", "Мария"],
    ["Алина", "Виктория"],
    ["Мария", "Дарья"]
  ];
  const lesbianActs = [
    "лизали друг другу",
    "трахали пальцами",
    "сосали сиськи",
    "тёрлись кисками",
    "кончили вместе"
  ];
  const acts = [
  "выебали раком",
  "дали в рот и кончили на лицо",
  "трахнули втроём",
  "пустили по кругу",
  "выебали в жопу"
];

export function advanceFriendAffairs({ world, worldId, roster, cityMs }) {
  if (!world || !worldId || !Number.isSafeInteger(cityMs)) return world;
  
  const field = "city_friend_affairs";
  const data = world[field] || { worldId, lastAt: 0, affairs: [] };
  if (data.worldId !== worldId) return world;
  
  const gap = (0.5 + (parseInt(digest(worldId, data.lastAt).slice(0, 4), 16) % 2) * 0.5) * DAY;
  if (cityMs - data.lastAt < gap) return world;
  
  const isLesbian = parseInt(digest(worldId, cityMs, "lesbian").slice(0, 4), 16) % 3 === 0;
  let friend, place, act;
  if (isLesbian) {
    const pair = pick(lesbianPairs, digest(worldId, cityMs, "pair"));
    friend = pair.join(" и ");
    place = pick(["дома", "в отеле", "в ванной", "на кровати"], digest(worldId, cityMs, "lplace"));
    act = pick(lesbianActs, digest(worldId, cityMs, "lact"));
  } else {
    friend = pick(friendNames, digest(worldId, cityMs, "friend"));
  place = pick(places, digest(worldId, cityMs, "place"));
  act = pick(acts, digest(worldId, cityMs, "act"));
  }
  
  const affairs = [...(data.affairs || []), {
    id: digest(worldId, cityMs, friend),
    friend,
    place,
    act,
    at: cityMs
  }].slice(-12);
  
  return {
    ...world,
    [field]: { worldId, lastAt: cityMs, affairs }
  };
}

export function formatFriendAffairsMemory({ world, worldId, cityMs }) {
  const data = world?.city_friend_affairs;
  if (!data || data.worldId !== worldId || !Array.isArray(data.affairs)) return "";
  const recent = data.affairs.filter(a => cityMs - a.at < 7 * DAY).slice(-4);
  if (!recent.length) return "";
  return "Подруги Софии тоже шлюхи: " + recent.map(a => 
    `${a.friend} ${a.place} — ${a.act}`
  ).join("; ") + ".";
}
