import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("post-turn fact archiving is awaited before the chat lease can exit", () => {
  const source = readFileSync(new URL("../src/bot.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /void\s+archiveStoryFacts\(story(?:,|\))/);
  assert.match(source, /await archiveStoryFacts\(story(?:,\s*\{[^}]*\})?\)[\s\S]{0,180}?return true;/);
});
