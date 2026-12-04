import test from "node:test";
import assert from "node:assert/strict";
import { getCharacterPortraitUpdate, detectPortraitImageMime } from "../src/image-generator.js";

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

test("full-body portrait update fills a missing 18+ portrait with the generated image", () => {
  const url = "https://example.invalid/character-fullbody-v5.png";
  assert.deepEqual(
    getCharacterPortraitUpdate({ portrait_url: "https://example.invalid/old-face.png" }, url),
    { portrait_url: url, portrait_18_url: url }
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
