import { getCityLocation } from "./city-navigation.js";

export const CITY_RESIDENT_START_LOCATIONS = Object.freeze([
  "residential", "center", "cafecounter", "restaurant", "mallshops", "reception", "gymweights",
]);
const fields = new Set(["name", "age", "profession", "personality", "appearance", "locationId", "startHour", "endHour"]);
const limited = (text, max) => Array.from(text).length <= max;
const punctuation = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .'\u2019\u2010\u2011-]*$/u;
const disallowed = /[\p{Cc}\p{Cf}\p{Cs}<>]/u;
const lookalikes = new Map(Object.entries({
  м:"m", а:"a", к:"k", с:"s", х:"x", c:"s", μ:"m", α:"a", κ:"k", χ:"x", ѕ:"s",
}));
const hour = value => Number.isInteger(value) && value >= 0 && value <= 23;

function isReserved(value) {
  const identity = value.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const key = Array.from(identity, char => lookalikes.get(char) ?? char).join("");
  return ["max", "maks"].includes(key);
}

function plainField(value, max) {
  if (value === undefined) return "";
  if (typeof value !== "string") return null;
  const text = value.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ").trim();
  return limited(text, max) && !disallowed.test(text.replace(/\n/g, "")) ? text : null;
}

export function parseCityResidentCreate(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
    Object.keys(input).some(field => !fields.has(field)) || typeof input.name !== "string" ||
    !Number.isInteger(input.age) || input.age < 18 || input.age > 120 || !hour(input.startHour) ||
    !hour(input.endHour) || input.startHour === input.endHour ||
    !CITY_RESIDENT_START_LOCATIONS.includes(input.locationId)) return null;
  const location = getCityLocation(input.locationId);
  if (!location || location.private === true) return null;
  const name = input.name.normalize("NFKC").replace(/\p{Zs}+/gu, " ").trim();
  if (!limited(name, 64) || disallowed.test(name) || !punctuation.test(name) || isReserved(name)) return null;
  const profession = plainField(input.profession, 120);
  const personality = plainField(input.personality, 1000);
  const appearance = plainField(input.appearance, 1000);
  if ([profession, personality, appearance].includes(null)) return null;
  return { name, age: input.age, profession, personality, appearance, locationId: input.locationId,
    startHour: input.startHour, endHour: input.endHour };
}

export async function readCityResidentCreate(request, maxBytes = 8192) {
  if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"] ?? ""))) {
    return { status: 415, error: "invalid_content_type" };
  }
  const declared = request.headers["content-length"];
  if (declared !== undefined && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) {
    return { status: 413, error: "too_large" };
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) return { status: 413, error: "too_large" };
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))); }
  catch { return { status: 400, error: "invalid_json" }; }
  const resident = parseCityResidentCreate(body);
  return resident ? { status: 200, resident } : { status: 400, error: "invalid_resident" };
}
