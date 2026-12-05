import test from "node:test";
import assert from "node:assert/strict";
import { isProtectedStory, normalizeStoryTitle } from "../src/protected-stories.js";

test("protects the Ждущий пёсик story regardless of case, ё spelling, or punctuation", () => {
  assert.equal(isProtectedStory({ title: "Ждущий пёсик" }), true);
  assert.equal(isProtectedStory({ title: "ЖДУЩИЙ ПЕСИК!" }), true);
  assert.equal(isProtectedStory({ title: "  Ждущий   пёсик  " }), true);
});

test("protects the original story by its stable database ID even if its title changes", () => {
  assert.equal(isProtectedStory({
    id: "65093068-5fc5-4f16-b74a-97b0a6bdda36",
    title: "Переименованная история",
  }), true);
});

test("does not protect unrelated stories", () => {
  assert.equal(isProtectedStory({ title: "Другая история" }), false);
  assert.equal(isProtectedStory({ title: "Ждущий котик" }), false);
  assert.equal(isProtectedStory(null), false);
});

test("normalizes title deterministically", () => {
  assert.equal(normalizeStoryTitle("Ждущий пёсик!"), "ждущий песик");
});
