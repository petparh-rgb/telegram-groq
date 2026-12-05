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

test("planner-selected speakers are limited to three validated cast members", () => {
  assert.deepEqual(
    selectStoryResponders("УЧАСТВУЮТ: anna-2 dmitry-4 vlad-5 sofia-1", cast).map((c) => c.id),
    ["anna-2", "dmitry-4", "vlad-5"],
  );
});

test("all characters participate when the active group contains three or fewer AI characters", () => {
  const smallCast = [cast[0], cast[1], cast[3]];
  assert.deepEqual(
    selectStoryResponders("УЧАСТВУЮТ: sofia-1", smallCast, "Продолжаем", 3).map((c) => c.id),
    ["sofia-1", "anna-2", "dmitry-4"],
  );
});

test("planner still selects up to three from a larger cast", () => {
  assert.deepEqual(
    selectStoryResponders("УЧАСТВУЮТ: anna-2 dmitry-4", cast, "Продолжаем", 3).map((c) => c.id),
    ["anna-2", "dmitry-4"],
  );
});

test("unknown IDs are ignored and duplicate IDs are removed", () => {
  assert.deepEqual(
    selectStoryResponders("УЧАСТВУЮТ: outsider anna-2 anna-2 sofia-1", cast).map((c) => c.id),
    ["anna-2", "sofia-1"],
  );
});

test("malformed plans prioritize the addressed character and rotate the fallback cast", () => {
  const first = selectStoryResponders("random plan", cast, "Анна, что думаешь?", 3, 0).map((c) => c.id);
  const second = selectStoryResponders("random plan", cast, "Анна, что думаешь?", 3, 1).map((c) => c.id);
  assert.equal(first[0], "anna-2");
  assert.equal(second[0], "anna-2");
  assert.equal(first.length, 3);
  assert.equal(second.length, 3);
  assert.notDeepEqual(first, second);
});

test("ВСЕ is capped to three speakers", () => {
  assert.equal(selectStoryResponders("УЧАСТВУЮТ: ВСЕ", cast).length, 3);
});

test("unified group mode can explicitly include the full cast", () => {
  assert.equal(selectStoryResponders("", cast, "", cast.length).length, cast.length);
});

test("empty cast returns no responders", () => {
  assert.deepEqual(selectStoryResponders("УЧАСТВУЮТ: ВСЕ", [], "Продолжаем"), []);
});

test("the player remains excluded because only attached AI characters are supplied", () => {
  const aiCast = cast.filter((c) => c.name !== "Макс");
  assert.deepEqual(selectStoryResponders("", aiCast, "", aiCast.length).map((c) => c.id), ["sofia-1", "anna-2", "dmitry-4", "vlad-5"]);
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

test("rotation gives every eligible speaker a chance, including the third planned speaker", () => {
  const members = [
    {id:"a", name:"Анна"}, {id:"b", name:"Борис"}, {id:"c", name:"Виктор"},
    {id:"d", name:"Дарья"}, {id:"e", name:"Елена"}
  ];
  const seen = new Set();
  for (let seed = 0; seed < 100; seed++) {
    const chosen = selectStoryResponders("УЧАСТВУЮТ: a b c", members, "", 3, seed);
    assert.deepEqual(chosen.slice(0, 2).map(c => c.id), ["a", "b"]);
    assert.equal(new Set(chosen.map(c => c.id)).size, 3);
    seen.add(chosen[2].id);
  }
  assert.deepEqual([...seen].sort(), ["c", "d", "e"]);
});
test("rotation preserves direct addressees", () => {
  const members = [
    {id:"a", name:"Анна"}, {id:"b", name:"Борис"}, {id:"c", name:"Виктор"},
    {id:"d", name:"Дарья"}, {id:"e", name:"Елена"}
  ];
  for (let seed = 0; seed < 20; seed++) {
    const chosen = selectStoryResponders("УЧАСТВУЮТ: a b c", members, "Дарья, Елена, что думаете?", 3, seed);
    assert.deepEqual(chosen.slice(0, 2).map(c => c.id), ["d", "e"]);
  }
});
