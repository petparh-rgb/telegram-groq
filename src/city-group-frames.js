import { randomUUID } from "node:crypto";
import { getCityLocation } from "./city-navigation.js";
import { projectWorldLocation } from "./city-world-location.js";
import { inspectCityImage } from "./city-image-storage.js";
import { selectCityScene } from "./city-scene-selector.js";
import { groupFrameKey, groupFramePeople, backdropMatchesLight } from "./city-group-frame-key.js";
import { createWeightedTtlCache } from "./bounded-resources.js";

const maxPeople = 12;
const maxFrameBytes = 8 * 1024 * 1024;
const frameLifetime = 6 * 60 * 60_000;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const activities = {
  gym: "training separately in athletic clothes",
  office: "going about their own work in business-casual clothes",
  cafe: "spending time independently in casual clothes",
  restaurant: "spending time independently in smart casual clothes",
  nightclub: "spending time independently in evening clothes",
  cityhall: "waiting or speaking at a municipal reception desk in everyday clothes",
  bank: "waiting at an information counter in a bank lobby in everyday clothes",
  stripclub: "standing in a neutral evening venue lobby, in fully clothed smart evening outfits",
  park: "taking a walk in outdoor clothes",
  waterfront: "taking a walk in outdoor clothes",
};

export function cityGroupRoster(world, residents, now = new Date(), eligible = () => true) {
  const members = new Map(residents.map(person => [String(person.id), person]));
  const groups = new Map();
  for (const id of Object.keys(world?.per_character || {})) {
    const observation = projectWorldLocation({ world_state: world }, id, now);
    if (!observation) continue;
    const person = members.get(id);
    if (!person || !eligible(person, observation)) continue;
    const locationId = observation.locationId;
    const group = groups.get(locationId) || [];
    group.push({ id, portraitUrl: person.portrait_url || null });
    groups.set(locationId, group);
  }
  for (const group of groups.values()) group.sort((a, b) => a.id.localeCompare(b.id));
  return groups;
}

export function createCityGroupFrames({ storage, loadAssets, generate, readPortrait, now = Date.now, newId = randomUUID }) {
  const cache = createWeightedTtlCache({ maxEntries: 12, maxBytes: 32 * 1024 * 1024, now });
  const queue = new Map();
  let active = false;
  let runningKey = null;

  function candidate(state, assets) {
    const location = getCityLocation(state?.view?.location?.id);
    const people = groupFramePeople(state?.groupPeople, id => uuid.test(String(id)), maxPeople);
    if (!location || location.private || state.paused || state.cityTime?.pending || !people) return null;
    const selected = selectCityScene({ state, assets, now: now() });
    if (selected.illustration !== "environment") return null;
    const backdrop = assets.find(asset => asset.id === selected.assetId);
    if (!backdropMatchesLight(backdrop, state.light)) return null;
    const zone = location.parent || (location.id.startsWith("club") ? "nightclub" : location.id);
    const activity = activities[zone] || "going about their own activities in everyday city clothes";
    const key = groupFrameKey(state, backdrop, people, activity);
    return { key, backdrop, people, activity, location };
  }

  function lookup(key) {
    return cache.get(key);
  }

  async function run() {
    if (active) return;
    active = true;
    try {
      while (queue.size) {
        const [slot, job] = queue.entries().next().value;
        queue.delete(slot);
        runningKey = job.key;
        let frame = null;
        try {
          const backdrop = await storage.readScene(job.backdrop);
          if (!backdrop) throw new Error("Missing backdrop");
          const references = [];
          for (const person of job.people) {
            const reference = await readPortrait(person.portraitUrl);
            if (!reference) throw new Error("Missing reference");
            references.push(reference);
          }
          const prompt = [
            "Create one photorealistic wide view for a fictional city simulation.",
            "The first reference is the exact setting, " + job.location.name + ". Preserve its layout and viewpoint.",
            "Show exactly " + references.length + " fictional adults, one for each subsequent reference in order.",
            "Preserve each distinct face and hair. All adults are fully clothed and visible in the same frame.",
            "Show the people " + job.activity + ". Frame each person from head to toe if the setting allows; preserve the reference layout. Do not depict an interaction or add any other people, text or logos.",
          ].join(" ");
          const bytes = await generate(prompt, [backdrop, ...references]);
          if (Buffer.isBuffer(bytes) && bytes.length <= maxFrameBytes) {
            const { contentType } = inspectCityImage(bytes);
            frame = { id: newId(), bytes, contentType };
          }
        } catch {
          // A failed job stays on the neutral illustration until it can be retried.
        }
        cache.set(job.key, { frame }, frame?.bytes.length || 0, frame ? frameLifetime : 60_000);
      }
    } finally { runningKey = null; active = false; }
  }

  function enqueue(state, assets) {
    const job = candidate(state, assets);
    if (!job || lookup(job.key)) return;
    const slot = state.povWorldId + "|" + job.location.id;
    if (runningKey === job.key || queue.get(slot)?.key === job.key) return;
    if (queue.size >= 24 && !queue.has(slot)) queue.delete(queue.keys().next().value);
    queue.set(slot, job);
    void run();
  }

  return {
    async prewarm({ worldId, groups, light, clockRevision = null }) {
      for (const [locationId, people] of groups) {
        if (people.length > maxPeople || people.some(person => !person.portraitUrl)) continue;
        const state = { povWorldId: worldId, view: { location: { id: locationId }, positionUpdatedAt: new Date(now()).toISOString() },
          viewpoint: "standing", light, groupPeople: people, cityTime: { revision: clockRevision } };
        try { enqueue(state, await loadAssets(state)); } catch {}
      }
    },
    current(state, assets) {
      const job = candidate(state, assets);
      if (!job) return null;
      enqueue(state, assets);
      const entry = lookup(job.key);
      return { frame: entry?.frame || null, pending: !entry };
    },
  };
}

export async function generateCityGroupFrame({ apiKey, prompt, references, fetchImpl = fetch }) {
  const form = new FormData();
  form.set("model", "gpt-image-1.5");
  form.set("prompt", prompt);
  form.set("size", "1536x1024");
  form.set("quality", "medium");
  form.set("input_fidelity", "high");
  form.set("output_format", "webp");
  for (const [index, reference] of references.entries()) {
    const { extension, contentType } = inspectCityImage(reference.bytes);
    form.append("image[]", new Blob([reference.bytes], { type: contentType }), "reference-" + index + "." + extension);
  }
  const response = await fetchImpl("https://api.openai.com/v1/images/edits", {
    method: "POST", headers: { Authorization: "Bearer " + apiKey }, body: form, signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) return null;
  const encoded = (await response.json()).data?.[0]?.b64_json;
  return typeof encoded === "string" && encoded.length <= Math.ceil(maxFrameBytes / 3) * 4
    ? Buffer.from(encoded, "base64") : null;
}
