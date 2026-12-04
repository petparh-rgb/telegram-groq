import test from "node:test";
import assert from "node:assert/strict";
import { getCharacterPortraitUpdate, detectPortraitImageMime, buildCharacterPortraitPrompt, getSofiaPortraitForMode } from "../src/image-generator.js";

test("full-body portrait update replaces an existing old 18+ portrait too", () => {
  const url = "https://example.invalid/character-fullbody-v6.png";
  assert.deepEqual(
    getCharacterPortraitUpdate({
      portrait_url: "https://example.invalid/old-face.png",
      portrait_18_url: "https://example.invalid/old-adult-face.png",
    }, url),
    { portrait_url: url, portrait_18_url: url }
  );
});

test("full-body portrait update fills a missing 18+ portrait with the generated image", () => {
  const url = "https://example.invalid/character-fullbody-v6.png";
  assert.deepEqual(
    getCharacterPortraitUpdate({ portrait_url: "https://example.invalid/old-face.png" }, url),
    { portrait_url: url, portrait_18_url: url }
  );
});

test("full-body portrait update replaces an older 18+ portrait when the style version changes", () => {
  const url = "https://example.invalid/character-fullbody-v6.png";
  const adultUrl = "https://example.invalid/character-adult-fullbody-v5.png";
  assert.deepEqual(
    getCharacterPortraitUpdate({
      portrait_url: "https://example.invalid/old-face.png",
      portrait_18_url: adultUrl,
    }, url),
    { portrait_url: url, portrait_18_url: url }
  );
});

test("full-body portrait update preserves an already current 18+ portrait", () => {
  const url = "https://example.invalid/character-fullbody-v6.png";
  const adultUrl = "https://example.invalid/character-adult-fullbody-v6.png";
  assert.deepEqual(
    getCharacterPortraitUpdate({
      portrait_url: "https://example.invalid/old-face.png",
      portrait_18_url: adultUrl,
    }, url),
    { portrait_url: url }
  );
});


test("portrait downloads are accepted only when the file signature is a supported image", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const webp = Buffer.from("RIFF0000WEBP", "ascii");
  const html = Buffer.from("<html>not an image</html>", "utf8");
  assert.equal(detectPortraitImageMime(png), "image/png");
  assert.equal(detectPortraitImageMime(jpeg), "image/jpeg");
  assert.equal(detectPortraitImageMime(webp), "image/webp");
  assert.equal(detectPortraitImageMime(html), null);
  assert.equal(detectPortraitImageMime(Buffer.alloc(0)), null);
});


test("Sofia has a separate full-body free-relationship portrait prompt", () => {
  const prompt = buildCharacterPortraitPrompt({
    id: "a68131a1-65b5-4fcc-a948-6ac7bc136c70",
    name: "София",
    age: 27,
    gender: "Женщина",
    profession: "Модель и блогер",
    appearance: "Длинные прямые чёрные волосы, оливковая кожа, тёмные глаза.",
    personality: "Уверенная, самостоятельная, амбициозная.",
  }, "free_cuckold");
  assert.match(prompt, /FULL-BODY, head-to-toe/);
  assert.match(prompt, /FREE-RELATIONSHIP VISUAL IDENTITY/);
  assert.match(prompt, /fitted evening outfit/i);
  assert.match(prompt, /NOT a dominatrix/i);
  assert.doesNotMatch(prompt, /BDSM collar|leather harness|latex corset/i);
  assert.match(prompt, /No children, no youthful appearance, no nudity/i);
});

test("Sofia has a separate full-body BDSM mistress portrait prompt", () => {
  const prompt = buildCharacterPortraitPrompt({
    id: "a68131a1-65b5-4fcc-a948-6ac7bc136c70",
    name: "София",
    age: 27,
    gender: "Женщина",
    profession: "Модель и блогер",
    appearance: "Длинные прямые чёрные волосы, оливковая кожа, тёмные глаза.",
    personality: "Уверенная, самостоятельная, амбициозная.",
  }, "mistress_slave");
  assert.match(prompt, /FULL-BODY, head-to-toe/);
  assert.match(prompt, /BDSM MISTRESS VISUAL IDENTITY/);
  assert.match(prompt, /black leather or matte latex corset/i);
  assert.match(prompt, /high-heeled thigh-high boots/i);
  assert.match(prompt, /No children, no youthful appearance, no nudity/i);
});

test("the Sofia-specific visual styles are not applied to other characters", () => {
  const prompt = buildCharacterPortraitPrompt({
    id: "other-id",
    name: "Алина",
    age: 25,
    gender: "Женщина",
  });
  assert.doesNotMatch(prompt, /BDSM MISTRESS|FREE-RELATIONSHIP VISUAL IDENTITY/);
});

test("Sofia portrait selection follows the active interaction mode", () => {
  const character = {
    portrait_url: "https://example.invalid/sofia-free.png",
    portrait_18_url: "https://example.invalid/sofia-mistress.png",
  };
  assert.equal(getSofiaPortraitForMode(character, "free_cuckold"), character.portrait_url);
  assert.equal(getSofiaPortraitForMode(character, "mistress_slave"), character.portrait_18_url);
  assert.equal(getSofiaPortraitForMode({ portrait_url: "free.png" }, "mistress_slave"), "free.png");
  assert.equal(getSofiaPortraitForMode({ portrait_18_url: "mistress.png" }, "free_cuckold"), "mistress.png");
});
