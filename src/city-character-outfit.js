import {citySofiaCanonicalPortrait,citySofiaCanonicalPortraitUrl} from "./city-civic-art.js";
import { getCityLocation } from "./city-navigation.js";
import { normalizePublicLocation, sanitizeWorldLocation } from "./city-world-location.js";
import { detectSafePortraitImage } from "./image-validation.js";

const styles = {
  gym: "athletic shirt, training trousers and sneakers",
  reception: "athletic shirt, training trousers and sneakers",
  gymlounge: "athletic shirt, training trousers and sneakers",
  office: "business-casual shirt, tailored trousers and work shoes",
  restaurant: "smart casual evening outfit",
  nightclub: "smart evening outfit suitable for a dance venue",
  cityhall: "neat everyday city clothes suitable for a municipal reception",
  bank: "smart casual clothes suitable for a bank lobby",
  stripclub: "a fully covered smart evening outfit in a neutral venue lobby",
  cafe: "comfortable smart casual daywear",
  park: "casual outdoor layers and walking shoes",
  waterfront: "light outdoor jacket and walking shoes",
};
const maxBytes = 4 * 1024 * 1024;
const cacheMs = 30 * 60_000;
const retryMs = 60_000;

export function cityOutfitPrompt(locationId) {
  if (!normalizePublicLocation(locationId)) return null;
  const location = getCityLocation(locationId);
  const family = location.parent || (locationId.startsWith("club") ? "nightclub" : locationId);
  const clothes = styles[family] || "comfortable everyday city clothes";
  return [
    "Photorealistic illustration of the same fictional adult in the reference image. Preserve their face and hair.",
    "Fully clothed, wearing " + clothes + ".",
    "Current public location: " + location.name + ". Render this setting behind the person.",
    "Natural pose, eye-level camera, detailed face, no other people, no text.",
  ].join(" ");
}

function publicPortraitUrl(value, portraitOrigin) {
  if(String(value)===citySofiaCanonicalPortraitUrl)return new URL(citySofiaCanonicalPortraitUrl);
  try {
    const source = new URL(value);
    return source.protocol === "https:" && source.origin === new URL(portraitOrigin).origin &&
      !source.username && !source.password && !source.search && !source.hash &&
      source.pathname.startsWith("/storage/v1/object/public/character-portraits/") ? source : null;
  } catch { return null; }
}

export async function readPublicCityPortrait(value, portraitOrigin, fetchImpl = fetch) {
  if(String(value)===citySofiaCanonicalPortraitUrl)return citySofiaCanonicalPortrait();
  const source = publicPortraitUrl(value, portraitOrigin);
  if (!source) return null;
  const response = await fetchImpl(source, { redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!response.ok || !response.body) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) return null;
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const type = detectSafePortraitImage(bytes);
  return type ? { bytes, contentType: type.mimeType } : null;
}

export function createCityCharacterOutfits({ loadState, generate, portraitOrigin, fetchImpl = fetch, now = Date.now }) {
  const cache = new Map();
  let active = 0;
  let nextStart = 0;

  async function get(userId, characterId) {
    const state = await loadState(userId, characterId);
    if (!state?.worldId || state.paused || state.cityTime?.pending) return null;
    const person = state.characters.find(item => item.characterId === characterId);
    const location = sanitizeWorldLocation(person?.observedLocation, new Date(now()));
    if (!location || location.locationId !== state.view.location.id) return null;

    const source = publicPortraitUrl(person.portraitUrl, portraitOrigin);
    if (!source) return null;

    const prompt = cityOutfitPrompt(location.locationId);
    const key = JSON.stringify([state.worldId, characterId, location.locationId, source.href]);
    for (const [id, entry] of cache) {
      if (!entry.pending && entry.expires <= now()) cache.delete(id);
    }
    const previous = cache.get(key);
    if (previous) return previous.pending ? { pending: true } : previous.image;
    if (active >= 2 || now() < nextStart) return { pending: true };
    if (cache.size >= 24) {
      const oldest = [...cache].find(([, entry]) => !entry.pending);
      if (oldest) cache.delete(oldest[0]);
    }

    cache.set(key, { pending: true });
    active++;
    nextStart = now() + 5000;
    void (async () => {
      let image = null;
      try {
        const reference = await readPublicCityPortrait(source, portraitOrigin, fetchImpl);
        if (!reference) return;
        const bytes = await generate(prompt, reference.bytes);
        const type = Buffer.isBuffer(bytes) && bytes.length <= maxBytes && detectSafePortraitImage(bytes);
        if (type) image = { bytes, contentType: type.mimeType, locationId: location.locationId };
      } catch {
        // Keep the canonical portrait available while the provider recovers.
      } finally {
        cache.set(key, { image, expires: now() + (image ? cacheMs : retryMs) });
        active--;
      }
    })();
    return { pending: true };
  }

  return { get };
}
