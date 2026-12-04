import test from "node:test";
import assert from "node:assert/strict";
import { detectSafePortraitImage, MAX_PORTRAIT_UPLOAD_BYTES } from "../src/image-validation.js";

test("accepts JPEG, PNG, and WebP based on file signatures", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, ...new Array(9).fill(0)]);
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(4).fill(0)]);
  const webp = Uint8Array.from([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")]);
  assert.deepEqual(detectSafePortraitImage(jpeg), { mimeType: "image/jpeg", extension: "jpg" });
  assert.deepEqual(detectSafePortraitImage(png), { mimeType: "image/png", extension: "png" });
  assert.deepEqual(detectSafePortraitImage(webp), { mimeType: "image/webp", extension: "webp" });
});

test("rejects SVG, HTML, and unsupported or malformed data regardless of MIME claim", () => {
  assert.equal(detectSafePortraitImage(new TextEncoder().encode("<svg><script>alert(1)</script></svg>")), null);
  assert.equal(detectSafePortraitImage(new TextEncoder().encode("<html>not an image</html>")), null);
  assert.equal(detectSafePortraitImage(new Uint8Array([0, 1, 2, 3])), null);
  assert.equal(detectSafePortraitImage(null), null);
});

test("portrait uploads have a bounded maximum size", () => {
  assert.equal(MAX_PORTRAIT_UPLOAD_BYTES, 10 * 1024 * 1024);
});
