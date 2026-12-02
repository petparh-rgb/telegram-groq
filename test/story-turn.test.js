import test from "node:test";
import assert from "node:assert/strict";
import { selectStoryResponders } from "../src/story-turn.js";

const cast = [
  { id: "sofia-1", name: "София" },
  { id: "anna-2", name: "Анна" },
  { id: "max-3", name: "Макс" },
  { id: "dmitry-4", name: "Дмитрий" },
  { id: "vlad-5", name: "Влад" },
];

test("all active story characters participate regardless of planner subset", () => {
  assert.deepEqual(
    selectStoryResponders("ОТВЕЧАЮТ: anna-2", cast, "София, что думаешь?").map((c) => c.id),
    cast.map((c) => c.id),
  );
});

test("ALL marker is not capped to three speakers", () => {
  assert.equal(selectStoryResponders("УЧАСТВУЮТ: ВСЕ", cast, "Все, ответьте!").length, cast.length);
});

test("NONE or malformed planner output cannot exclude active participants", () => {
  assert.deepEqual(selectStoryResponders("ОТВЕЧАЮТ: NONE", cast, "Продолжаем").map((c) => c.id), cast.map((c) => c.id));
  assert.deepEqual(selectStoryResponders("random plan", cast, "Продолжаем").map((c) => c.id), cast.map((c) => c.id));
});

test("empty cast returns no responders", () => {
  assert.deepEqual(selectStoryResponders("УЧАСТВУЮТ: ВСЕ", [], "Продолжаем"), []);
});

test("the player remains excluded because only attached AI characters are supplied", () => {
  const aiCast = cast.filter((c) => c.name !== "Макс");
  assert.deepEqual(selectStoryResponders("", aiCast).map((c) => c.id), ["sofia-1", "anna-2", "dmitry-4", "vlad-5"]);
});
