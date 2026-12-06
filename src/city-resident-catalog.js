const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const PROFILE_KEY = /^[a-z][a-z0-9_-]{0,63}$/;
const normalizeName = name => String(name ?? "").trim().normalize("NFC").toLocaleLowerCase("ru-RU").replaceAll("ё", "е");

function normalizeId(value) {
  if (typeof value !== "string" || !UUID.test(value)) throw new TypeError("Invalid resident or world ID");
  return value.toLowerCase();
}

// Keep the preview compatible with the weekly shift accepted by
// city_world_residents. City forecasts and roster reads belong to POP-03.
const SHIFT_LOCATIONS = new Set([
  "nightclub", "clubbar", "reception", "gymweights", "cafecounter",
  "restaurant", "mallshops", "residential", "center",
]);

function normalizeSchedule(schedule, mode) {
  if (schedule == null && mode === "existing") return {};
  const { days, start, end, location, activity } = schedule ?? {};
  if (!Array.isArray(days) || !days.length || days.length > 7 || new Set(days).size !== days.length
    || days.some(day => !Number.isInteger(day) || day < 0 || day > 6)
    || !Number.isInteger(start) || start < 0 || start > 23
    || !Number.isInteger(end) || end < 0 || end > 23 || start === end
    || !SHIFT_LOCATIONS.has(location)
    || typeof activity !== "string" || !activity.trim() || Array.from(activity.trim()).length > 120) {
    throw new TypeError("Invalid resident shift");
  }
  if (["nightclub", "clubbar"].includes(location)
    && !((start >= 22 && (end > start || end <= 6)) || (start < 6 && end > start && end <= 6))) {
    throw new TypeError("Resident shift is outside club hours");
  }
  return {
    schedule_days: [...days].sort((a, b) => a - b),
    schedule_start: start,
    schedule_end: end,
    schedule_location: location,
    schedule_activity: activity.trim(),
  };
}

// Preview only: explicit IDs and approval are required. No name-based adoption,
// no patching existing profiles, and no partial writes on a rejected manifest.
export function planResidentImport({ worldId, characters, memberships, approvedProfiles }) {
  const scope = normalizeId(worldId);
  const profilesById = new Map(characters.map(profile => [normalizeId(profile.id), profile]));
  const linkedById = new Map();
  for (const membership of memberships) {
    const characterId = normalizeId(membership.character_id);
    if (linkedById.has(characterId)) throw new Error("Resident has multiple world memberships");
    linkedById.set(characterId, membership);
  }
  const inWorld = memberships.filter(row => normalizeId(row.world_id) === scope);
  const residentKeys = new Set(inWorld.map(row => row.profile_key));
  const names = new Set(inWorld.map(row => {
    const profile = profilesById.get(normalizeId(row.character_id));
    if (!profile) throw new Error("Resident profile is missing");
    return normalizeName(profile.name);
  }));
  const unassignedNames = new Set(characters.filter(profile => !linkedById.has(normalizeId(profile.id)))
    .map(profile => normalizeName(profile.name)));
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

    const shift = normalizeSchedule(entry.schedule, mode);
    const existing = linkedById.get(characterId);
    if (existing) {
      if (normalizeId(existing.world_id) !== scope) throw new Error("Resident ID is assigned to another world");
      if (existing.profile_key != null && existing.profile_key !== profileKey) {
        throw new Error("Resident ID is already bound to another profile key");
      }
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
    addMemberships.push({
      world_id: scope,
      character_id: characterId,
      ...(Object.keys(shift).length ? { profile_key: profileKey, ...shift } : {}),
    });
  }
  return { createProfiles, addMemberships, unchanged };
}
