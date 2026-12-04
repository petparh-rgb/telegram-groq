import test from "node:test";
import assert from "node:assert/strict";
import { mapInBatches, selectStoryResponders } from "../src/story-turn.js";

const cast = [
  { id: "sofia-1", name: "София" },
  { id: "anna-2", name: "Анна" },
  { id: "max-3", name: "Макс" },
  { id: "dmitry-4", name: "Дмитрий" },
  { id: "vlad-5", name: "Влад" },
];

test("individual mode selects the characters explicitly named by the planner", () => {
  assert.deepEqual(
    selectStoryResponders("ОТВЕЧАЮТ СЕЙЧАС: anna-2, dmitry-4", cast, "София, что думаешь?").map((c) => c.id),
    ["anna-2", "dmitry-4"],
  );
});

test("individual mode caps planner selection at three characters", () => {
  assert.deepEqual(
    selectStoryResponders("ОТВЕЧАЮТ СЕЙЧАС: sofia-1, anna-2, dmitry-4, vlad-5", cast).map((c) => c.id),
    ["sofia-1", "anna-2", "dmitry-4"],
  );
});

test("malformed planner output favors explicitly addressed characters and caps the fallback", () => {
  assert.deepEqual(
    selectStoryResponders("random plan", cast, "София, Анна и Дмитрий, подойдите.").map((c) => c.id),
    ["sofia-1", "anna-2", "dmitry-4"],
  );
  assert.deepEqual(
    selectStoryResponders("ОТВЕЧАЮТ СЕЙЧАС: NONE", cast, "Продолжаем").map((c) => c.id),
    ["sofia-1", "anna-2", "max-3"],
  );
});

test("empty plan remains the explicit all-cast behavior for unified group mode", () => {
  assert.deepEqual(selectStoryResponders("", cast, "Продолжаем").map((c) => c.id), cast.map((c) => c.id));
});

test("empty cast returns no responders", () => {
  assert.deepEqual(selectStoryResponders("УЧАСТВУЮТ: ВСЕ", [], "Продолжаем"), []);
});

test("the player remains excluded because only attached AI characters are supplied", () => {
  const aiCast = cast.filter((c) => c.name !== "Макс");
  assert.deepEqual(selectStoryResponders("", aiCast).map((c) => c.id), ["sofia-1", "anna-2", "dmitry-4", "vlad-5"]);
});

test("character batches run concurrently within the limit and preserve result order", async () => {
  const started = [];
  const completed = [];
  let active = 0;
  let maxActive = 0;
  const results = await mapInBatches([1, 2, 3, 4, 5], 2, async (value) => {
    started.push(value);
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setTimeout(resolve, value === 1 ? 12 : 2));
    active -= 1;
    completed.push(value);
    return value * 10;
  });

  assert.deepEqual(started, [1, 2, 3, 4, 5]);
  assert.deepEqual(results, [10, 20, 30, 40, 50]);
  assert.equal(maxActive, 2);
  assert.ok(completed.indexOf(2) < completed.indexOf(1), "within a batch, workers may finish out of order");
});

test("character batches reject invalid limits", async () => {
  await assert.rejects(() => mapInBatches([1], 0, async (value) => value), /batchSize/);
});
