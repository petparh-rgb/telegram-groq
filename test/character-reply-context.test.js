import test from "node:test";
import assert from "node:assert/strict";
import { loadCharacterReplyContext } from "../src/character-reply-context.js";

test("optional character context failures degrade independently without losing story history", async () => {
  const warnings = [];
  const result = await loadCharacterReplyContext({
    history: async () => [{ role: "user", content: "Продолжай" }],
    memories: async () => { throw new Error("memory table timeout"); },
    longTermMemories: async () => ["София помнит встречу"],
    privatePhoneContext: async () => { throw new Error("call_messages unavailable"); },
    worldLifeContext: async () => "Сегодня дождь",
    outgoingRelations: async () => [],
    incomingRelations: async () => { throw new Error("relation query failed"); },
    archivedFactContext: async () => "",
  }, (source, error) => warnings.push([source, error.message]));

  assert.equal(result.history[0].content, "Продолжай");
  assert.deepEqual(result.memories, []);
  assert.deepEqual(result.longTermMemories, ["София помнит встречу"]);
  assert.equal(result.privatePhoneContext, "");
  assert.equal(result.worldLifeContext, "Сегодня дождь");
  assert.deepEqual(result.incomingRelations, []);
  assert.equal(warnings.length, 3);
});

test("required story history failure still aborts generation", async () => {
  await assert.rejects(
    loadCharacterReplyContext({
      history: async () => { throw new Error("messages unavailable"); },
      memories: async () => ["optional"],
    }),
    (error) => error.code === "REQUIRED_STORY_CONTEXT_UNAVAILABLE" && error.contextSource === "history"
  );
});

test("missing required history loader is rejected", async () => {
  await assert.rejects(loadCharacterReplyContext({ memories: async () => [] }), /requires a history loader/);
});
