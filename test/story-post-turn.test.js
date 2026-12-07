import test from "node:test";
import assert from "node:assert/strict";
import { readDeliveredMiniDialogue, recoverDeliveredGroupTurn, runStoryPostTurn } from "../src/story-post-turn.js";

function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}
test("scene and pair relationships start together, player relationships follow pair", async () => {
  const scene = deferred(), pair = deferred(), player = deferred();
  const started = [];
  let timings;
  const task = runStoryPostTurn({
    updateScene: () => { started.push("scene"); return scene.promise; },
    updatePairRelations: () => { started.push("pair"); return pair.promise; },
    updatePlayerRelations: () => { started.push("player"); return player.promise; },
    onTiming: value => { timings = value; },
  });
  assert.deepEqual(started, ["scene", "pair"]);
  pair.resolve(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(started, ["scene", "pair", "player"]);
  player.resolve(true);
  scene.resolve("saved");
  assert.equal(await task, true);
  assert.ok(timings.totalMs >= 0);
});
test("waits for other branch after rejection before releasing turn", async () => {
  const scene = deferred();
  const pair = deferred();
  let completed = false;
  const task = runStoryPostTurn({
    updateScene: () => scene.promise,
    updatePairRelations: () => pair.promise,
    updatePlayerRelations: () => true,
  }).then(() => { completed = true; }, error => { completed = true; throw error; });
  const result = assert.rejects(task, /database failure/);
  pair.reject(new Error("database failure"));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(completed, false);
  scene.resolve("saved");
  await result;
});
test("unsuccessful relationship write prevents turn completion", async () => {
  assert.equal(await runStoryPostTurn({
    updateScene: () => "saved",
    updatePairRelations: () => false,
    updatePlayerRelations: () => true,
  }), false);
});

test("the next Telegram turn resumes only derived writes for an exact delivered group scene", async () => {
  const characters = [{ id: "alice" }, { id: "bob" }];
  const turn = {
    id: "77", telegram_chat_id: "123", telegram_message_id: 10,
    turn_generation_mode: "group", turn_responder_ids: ["alice", "bob"],
  };
  const replies = [
    { character_id: "bob", content: "Второй ответ", delivered_at: "2026-12-06T00:00:00Z" },
    { character_id: "alice", content: "Первый ответ", delivered_at: "2026-12-06T00:00:00Z" },
  ];
  let completed = 0;
  let attempt = 0;
  const options = {
    story: { id: "story", characters },
    turn, chatId: 123, messageId: 11,
    readReplies: async (...args) => {
      assert.deepEqual(args, ["story", "123", 10]);
      return replies;
    },
    complete: async (source, dialogue) => {
      assert.equal(source.id, "77");
      assert.deepEqual(dialogue, [
        { character: characters[0], answer: "Первый ответ" },
        { character: characters[1], answer: "Второй ответ" },
      ]);
      if (++attempt === 1) throw new Error("Derived write interrupted");
      source.processed_at = "2026-12-06T00:01:00Z";
      completed++;
    },
  };
  await assert.rejects(recoverDeliveredGroupTurn(options), /Derived write interrupted/);
  assert.equal(await recoverDeliveredGroupTurn(options), true);
  assert.equal(await recoverDeliveredGroupTurn(options), false);
  assert.equal(completed, 1);

  const pending = { ...turn, processed_at: null };
  for (const change of [
    { chatId: 999 },
    { messageId: 10 },
    { turn: { ...pending, mini_story_turn: true } },
    { readReplies: async () => replies.slice(0, 1) },
    { readReplies: async () => [replies[0], { ...replies[1], delivered_at: null }] },
    { readReplies: async () => [replies[0], { ...replies[1], character_id: "other" }] },
  ]) {
    assert.equal(await recoverDeliveredGroupTurn({ ...options, turn: pending, ...change }), false);
  }
  assert.equal(completed, 1);
});

test("Mini App resumes only finalization when all exact saved replies were delivered", () => {
  const turn = { id: "17", mini_story_turn: true, turn_responder_ids: ["a", "b"] };
  const characters = [{ id: "a" }, { id: "b" }];
  const a = { character_id: "a", content: "Первый ответ", delivered_at: "2026-12-07T15:00:00Z" };
  const b = { ...a, character_id: "b", content: "Второй ответ" };
  assert.deepEqual(readDeliveredMiniDialogue(turn, [b, a], characters), [
    { character: characters[0], answer: a.content },
    { character: characters[1], answer: b.content },
  ]);
  assert.equal(readDeliveredMiniDialogue(turn, [a], characters), null);
  assert.equal(readDeliveredMiniDialogue(turn, [a, { ...b, delivered_at: null }], characters), null);
  assert.equal(readDeliveredMiniDialogue(turn, [a, a], characters), null);
});
