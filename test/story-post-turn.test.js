import test from "node:test";
import assert from "node:assert/strict";
import { runStoryPostTurn } from "../src/story-post-turn.js";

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
