import test from "node:test";
import assert from "node:assert/strict";
import { getCharacterPortraitUpdate } from "../src/image-generator.js";

test("full-body portrait update replaces an existing old 18+ portrait too", () => {
  const url = "https://example.invalid/character-fullbody-v5.png";
  assert.deepEqual(
    getCharacterPortraitUpdate({
      portrait_url: "https://example.invalid/old-face.png",
      portrait_18_url: "https://example.invalid/old-adult-face.png",
    }, url),
    { portrait_url: url, portrait_18_url: url }
  );
});

test("full-body portrait update leaves an absent 18+ portrait absent", () => {
  const url = "https://example.invalid/character-fullbody-v5.png";
  assert.deepEqual(
    getCharacterPortraitUpdate({ portrait_url: "https://example.invalid/old-face.png" }, url),
    { portrait_url: url }
  );
});

test("full-body portrait update preserves an already versioned 18+ portrait", () => {
  const url = "https://example.invalid/character-fullbody-v5.png";
  const adultUrl = "https://example.invalid/character-adult-fullbody-v5.png";
  assert.deepEqual(
    getCharacterPortraitUpdate({
      portrait_url: "https://example.invalid/old-face.png",
      portrait_18_url: adultUrl,
    }, url),
    { portrait_url: url }
  );
});
