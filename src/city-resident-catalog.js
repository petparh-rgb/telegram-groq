import { normalizePublicLocation } from "./city-world-location.js";

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const PROFILE_KEY = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const normalizeName = name => String(name ?? "").trim().normalize("NFC").toLocaleLowerCase("ru-RU").replaceAll("ё", "е");

function normalizeId(value) {
  if (typeof value !== "string" || !UUID.test(value)) throw new TypeError("Invalid resident or world ID");
  return value.toLowerCase();
}

function normalizeSchedule(schedule) {
  if (!Array.isArray(schedule) || schedule.length > 28) throw new TypeError("Invalid resident schedule");
  const slots = schedule.map(slot => {
    const { day, startMinute, endMinute, locationId, activity } = slot ?? {};
    if (!Number.isInteger(day) || day < 0 || day > 6
      || !Number.isInteger(startMinute) || startMinute < 0
      || !Number.isInteger(endMinute) || endMinute > 1440 || startMinute >= endMinute
      || !normalizePublicLocation(locationId)
      || typeof activity !== "string" || !activity.trim() || activity.length > 120) {
      throw new TypeError("Invalid resident schedule slot");
    }
    return { day, startMinute, endMinute, locationId, activity: activity.trim() };
  }).sort((a, b) => a.day - b.day || a.startMinute - b.startMinute);
  if (slots.some((slot, i) => i && slot.day === slots[i - 1].day && slot.startMinute < slots[i - 1].endMinute)) {
    throw new TypeError("Overlapping resident schedule slots");
  }
  return slots;
}

// Server-side catalogue. Callers must resolve worldId from their authenticated scope.
export function readWorldResidents(worldId, characters, memberships) {
  const scope = normalizeId(worldId);
  const profiles = new Map(characters.map(profile => [normalizeId(profile.id), profile]));
  return memberships.filter(row => normalizeId(row.worldId) === scope).map(row => {
    const characterId = normalizeId(row.characterId);
    const profile = profiles.get(characterId);
    if (!profile) throw new Error("Resident profile is missing");
    return { characterId, profileKey: row.profileKey, profile, schedule: row.schedule };
  });
}

// Preview only: explicit IDs and approval are required. No name-based adoption,
// no patching existing profiles, and no partial writes on a rejected manifest.
export function planResidentImport({ worldId, characters, memberships, approvedProfiles }) {
  const scope = normalizeId(worldId);
  const residents = readWorldResidents(scope, characters, memberships);
  const profilesById = new Map(characters.map(profile => [normalizeId(profile.id), profile]));
  const linkedIds = new Set(memberships.map(row => normalizeId(row.characterId)));
  const unassignedNames = new Set(characters.filter(profile => !linkedIds.has(normalizeId(profile.id)))
    .map(profile => normalizeName(profile.name)));
  const residentsById = new Map(residents.map(resident => [resident.characterId, resident]));
  const residentKeys = new Set(residents.map(resident => resident.profileKey));
  const names = new Set(residents.map(resident => normalizeName(resident.profile.name)));
  const seenIds = new Set();
  const seenKeys = new Set();
  const createProfiles = [];
  const addMemberships = [];
  const unchanged = [];

  for (const entry of approvedProfiles) {
    const { profileKey, approved, mode, profile } = entry;
    if (approved !== true || typeof profileKey !== "string" || !PROFILE_KEY.test(profileKey)
      || !["new", "existing"].includes(mode)) {
      throw new TypeError("Invalid or unapproved resident profile");
    }
    const characterId = normalizeId(profile?.id);
    if (seenIds.has(characterId) || seenKeys.has(profileKey)) throw new Error("Duplicate resident in import");
    seenIds.add(characterId);
    seenKeys.add(profileKey);

    const schedule = normalizeSchedule(entry.schedule);
    const existing = residentsById.get(characterId);
    if (existing) {
      if (existing.profileKey !== profileKey) throw new Error("Resident ID is already bound to another profile key");
      unchanged.push(characterId);
      continue;
    }
    if (residentKeys.has(profileKey)) throw new Error("Resident profile key is already bound to another ID");

    const persistedProfile = profilesById.get(characterId);
    if (mode === "new" && persistedProfile) throw new Error("New resident ID already exists");
    if (mode === "existing" && !persistedProfile) throw new Error("Existing resident ID was not found");
    const chosenProfile = persistedProfile ?? profile;
    const name = normalizeName(chosenProfile.name);
    const age = String(chosenProfile.age ?? "").trim();
    if (!name || ["макс", "max"].includes(name) || !/^\d{2,3}$/.test(age)
      || Number(age) < 18 || Number(age) > 120) throw new TypeError("Invalid adult resident");
    if (names.has(name)) throw new Error("Resident name already exists in this world");

    if (!persistedProfile) {
      if (unassignedNames.has(name)) throw new Error("Unassigned resident with this name needs an explicit existing ID");
      if (typeof profile.profession !== "string" || !profile.profession.trim()) throw new TypeError("Resident profession is required");
      createProfiles.push({ ...profile, id: characterId });
    }
    names.add(name);
    addMemberships.push({ worldId: scope, characterId, profileKey, schedule });
  }
  return { createProfiles, addMemberships, unchanged };
}

// Only a forecast. An available slot does not assert attendance or visibility.
export function getResidentScheduleSlot(resident, cityTime) {
  if (!(cityTime instanceof Date) || !Number.isFinite(cityTime.getTime())) throw new TypeError("Invalid city time");
  const day = cityTime.getUTCDay();
  const minute = cityTime.getUTCHours() * 60 + cityTime.getUTCMinutes();
  return resident.schedule.find(slot => slot.day === day && minute >= slot.startMinute && minute < slot.endMinute) ?? null;
}
