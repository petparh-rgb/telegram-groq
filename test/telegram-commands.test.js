import test from "node:test";
import assert from "node:assert/strict";
import { isStartCommandText } from "../src/telegram-commands.js";

test("recognizes plain /start", () => {
  assert.equal(isStartCommandText("/start"), true);
});

test("recognizes /start addressed to the bot", () => {
  assert.equal(isStartCommandText("/start@MemoryAI_bot"), true);
});

test("recognizes Telegram deep-link payloads", () => {
  assert.equal(isStartCommandText("/start ref_123"), true);
});

test("ignores other commands and ordinary text", () => {
  assert.equal(isStartCommandText("/startled"), false);
  assert.equal(isStartCommandText("/help"), false);
  assert.equal(isStartCommandText("hello"), false);
  assert.equal(isStartCommandText(undefined), false);
});
