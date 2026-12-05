import test from "node:test";
import assert from "node:assert/strict";
import { isProtectedStory, normalizeStoryTitle } from "../src/protected-stories.js";

test("protects the Ждущий пёсик story regardless of case, ё spelling, or punctuation", () => {
  assert.equal(isProtectedStory({ title: "Ждущий пёсик" }), true);
  assert.equal(isProtectedStory({ title: "ЖДУЩИЙ ПЕСИК!" }), true);
  assert.equal(isProtectedStory({ title: "  Ждущий   пёсик  " }), true);
});

test("does not protect unrelated stories", () => {
  assert.equal(isProtectedStory({ title: "Другая история" }), false);
  assert.equal(isProtectedStory({ title: "Ждущий котик" }), false);
  assert.equal(isProtectedStory(null), false);
});

test("normalizes title deterministically", () => {
  assert.equal(normalizeStoryTitle("Ждущий пёсик!"), "ждущий песик");
});
