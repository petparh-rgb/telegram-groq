import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const bot=readFileSync(new URL("../src/bot.js",import.meta.url),"utf8");
test("main menu uses an inline Web App launch, not an unauthenticated reply-keyboard launch",()=>{
 const menu=bot.slice(bot.indexOf("async function showMainMenu(ctx)"),bot.indexOf('bot.command("help"'));
 assert.match(menu,/new Keyboard\(\)\.text\("🏙 Город"\)\.text\("\/hangup"\)/);
 assert.match(menu,/new InlineKeyboard\(\)\.webApp\("🗺 Открыть Mini App", miniAppUrl\)/);
 assert.match(menu,/miniAppUrl && ctx\.chat\?\.type === "private"/);
 assert.doesNotMatch(menu,/keyboard\.webApp/);
});