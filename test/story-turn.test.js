import test from "node:test";
import assert from "node:assert/strict";
import { selectStoryResponders } from "../src/story-turn.js";

const cast = [
  { id: "sofia-1", name: "София" },
  { id: "anna-2", name: "Анна" },
  { id: "max-3", name: "Макс" },
];

test("directly addressed character overrides planner selection", () => {
  assert.deepEqual(
    selectStoryResponders("ОТВЕЧАЮТ: anna-2", cast, "София, что думаешь?").map((c) => c.id),
    ["sofia-1"],
  );
});

test("planner can select a small relevant subset", () => {
  assert.deepEqual(
    selectStoryResponders("ОТВЕЧАЮТ: anna-2, sofia-1", cast, "Что будете делать?").map((c) => c.id),
    ["anna-2", "sofia-1"],
  );
});

test("all marker is capped to three speakers", () => {
  assert.equal(selectStoryResponders("ОТВЕЧАЮТ: ВСЕ", cast, "Все, ответьте!").length, 3);
});

test("NONE is a valid silent turn and does not force a random speaker", () => {
  assert.deepEqual(selectStoryResponders("ОТВЕЧАЮТ: NONE", cast, "Продолжаем"), []);
  assert.deepEqual(selectStoryResponders("ОТВЕЧАЮТ: НИКТО", cast, "Продолжаем"), []);
});

test("malformed or missing planner output falls back to one character", () => {
  assert.deepEqual(selectStoryResponders("random plan", cast, "Продолжаем").map((c) => c.id), ["sofia-1"]);
});

test("unknown IDs are ignored and never create imaginary speakers", () => {
  assert.deepEqual(selectStoryResponders("ОТВЕЧАЮТ: unknown", cast, "Продолжаем").map((c) => c.id), ["sofia-1"]);
});

test("the player persona is never selected as an AI character", () => {
  assert.deepEqual(
    selectStoryResponders("ОТВЕЧАЮТ: anna-2", cast, "Макс, я обращаюсь ко всем", 2, "Макс").map((c) => c.id),
    ["anna-2"],
  );
});
