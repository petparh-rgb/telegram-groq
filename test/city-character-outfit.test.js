import test from "node:test";
import assert from "node:assert/strict";
import { cityOutfitPrompt, createCityCharacterOutfits } from "../src/city-character-outfit.js";

test("outfit prompts use the public zone and its clothing context", () => {
  assert.match(cityOutfitPrompt("gymweights"), /athletic shirt/);
  assert.match(cityOutfitPrompt("officework"), /business-casual/);
  assert.match(cityOutfitPrompt("parkalley"), /outdoor layers/);
  assert.equal(cityOutfitPrompt("gymchanging"), null);
  assert.equal(cityOutfitPrompt("home"), null);
});

test("outfits deduplicate generation and are served only for a current co-location in scope", async () => {
  const now = Date.parse("2026-12-06T16:00:00Z");
  const origin = "https://project.supabase.co";
  const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
  const person = {
    characterId: "sofia",
    portraitUrl: origin + "/storage/v1/object/public/character-portraits/sofia.png",
    observedLocation: { locationId: "gymweights", observedAt: new Date(now).toISOString() },
  };
  const state = { worldId: "world-a", view: { location: { id: "gymweights" } }, characters: [person] };
  let calls = 0;
  let finish;
  const service = createCityCharacterOutfits({
    loadState: async user => user === 1 ? state : null,
    portraitOrigin: origin,
    now: () => now,
    fetchImpl: async () => new Response(png),
    generate: async (prompt, reference) => {
      assert.match(prompt, /athletic shirt/);
      assert.deepEqual(reference, png);
      calls++;
      return new Promise(resolve => { finish = resolve; });
    },
  });
  assert.equal(await service.get(2, "sofia"), null);
  assert.deepEqual(await service.get(1, "sofia"), { pending: true });
  assert.deepEqual(await service.get(1, "sofia"), { pending: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 1);
  finish(png);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(await service.get(1, "sofia"), { bytes: png, contentType: "image/png", locationId: "gymweights" });
  state.view.location.id = "gym";
  assert.equal(await service.get(1, "sofia"), null);
  state.view.location.id = "gymweights";
  state.paused = true;
  assert.equal(await service.get(1, "sofia"), null);
});
