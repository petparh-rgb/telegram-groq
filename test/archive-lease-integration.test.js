import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/bot.js", import.meta.url), "utf8");

test("City archive leaves the chat lease only with a frozen boundary and all archive writers share the story lease", () => {
  assert.match(source, /return sharedWorldChatLock\("story-fact-archive:" \+ storyId,/);
  assert.match(source, /messageParams\.id = "lte\." \+ maxMessageId/);
  assert.match(source, /ctx\.deferStoryArchive\(story,\{\.\.\.archiveOptions,maxMessageId\}\)/);
  assert.match(source, /observation\.finish\(\);\s+if \(archiveTask\) deferredCityArchive\.enqueue/);
  assert.match(source, /await archiveStoryFacts\(story,archiveOptions\)[\s\S]{0,180}?return true;/);
  assert.match(source, /processed = await archiveStoryFacts\(storyToArchive, \{ flushAll: true \}\)/);
});
