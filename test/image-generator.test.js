import test from "node:test";
import assert from "node:assert/strict";
import { getSofiaPortraitForMode } from "../src/image-generator.js";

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
