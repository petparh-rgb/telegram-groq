import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const phone = readFileSync(new URL("../src/phone.js", import.meta.url), "utf8");
const bot = readFileSync(new URL("../src/bot.js", import.meta.url), "utf8");

test("phone turn refreshes memory with current message before generating reply", () => {
  const turn = phone.slice(phone.indexOf("async function handleCallMessageNow"), phone.indexOf("async function showHeldCallsNow"));
  assert.match(turn, /await getCharacterMemoryContext\(\s*call\.character\.id, ctx\.chat\.id, call\.story, String\(message \|\| ""\)\s*\)/);
  assert.match(turn, /generateCharacterReplySafely\([\s\S]*?turnMemoryContext,/);
});
test("phone memory loader forwards query to personal and archived recall", () => {
  const start = bot.indexOf("getCharacterMemoryContext: async");
  const loader = bot.slice(start, bot.indexOf("getRelationshipSettingsContext:", start));
  assert.match(loader, /getWorldIdForChat\(chatId\)/);
  assert.match(loader, /worldLife.getCharacterContext\(worldId, characterId, query\)/);
  assert.match(loader, /getLongTermMemories\(characterId, query\)/);
  assert.match(loader, /getArchivedFactContext\(memoryStory\?\.id \|\| null, characterId, query,/);
});
