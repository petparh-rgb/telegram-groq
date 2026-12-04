// Regression coverage for the isolated Sofia draft editor.
import test from "node:test";
import assert from "node:assert/strict";
import {
  getSofiaDraft,
  setSofiaDraftField,
  importSofiaDraft,
  exportSofiaDraft,
  getSofiaDraftFields,
} from "../src/sofia-draft.js";

test("Sofia draft starts empty and exposes editable sections", () => {
  const draft = getSofiaDraft("chat-a");
  assert.equal(draft.vocabulary, "");
  assert.equal(draft.max_role, "");
  assert.equal(draft.max_not_role, "");
  assert.equal(getSofiaDraftFields().length, 9);
});

test("draft fields are isolated by chat and can be edited", () => {
  setSofiaDraftField("chat-a", "vocabulary", "грубая лексика");
  assert.equal(getSofiaDraft("chat-a").vocabulary, "грубая лексика");
  assert.equal(getSofiaDraft("chat-b").vocabulary, "");
});

test("draft export can be imported without losing content", () => {
  setSofiaDraftField("chat-a", "max_role", "Роль подробно");
  const payload = exportSofiaDraft("chat-a");
  importSofiaDraft("chat-b", payload);
  assert.equal(getSofiaDraft("chat-b").max_role, "Роль подробно");
});

test("import rejects unknown value types and oversized fields", () => {
  assert.throws(() => importSofiaDraft("chat-c", JSON.stringify({ vocabulary: 42 })));
  assert.throws(() => importSofiaDraft("chat-c", JSON.stringify({ vocabulary: "x".repeat(3501) })));
});

test("field setter enforces the per-section limit", () => {
  assert.throws(() => setSofiaDraftField("chat-limit", "vocabulary", "x".repeat(3501)));
});

test("unknown fields cannot be written", () => {
  assert.throws(() => setSofiaDraftField("chat-a", "system_prompt", "unsafe"));
});

test("draft round-trip preserves multiline Unicode and punctuation", () => {
  const value = "  София: «ну что, Макс? 😈»\\nВторая строка — без потерь.  ";
  setSofiaDraftField("unicode-a", "examples", value);
  const exported = exportSofiaDraft("unicode-a");
  importSofiaDraft("unicode-b", exported);
  assert.equal(getSofiaDraft("unicode-b").examples, value.trim());
});

test("failed import leaves the existing draft unchanged", () => {
  setSofiaDraftField("atomic-a", "vocabulary", "исходный словарь");
  assert.throws(() => importSofiaDraft("atomic-a", "{broken json"));
  assert.equal(getSofiaDraft("atomic-a").vocabulary, "исходный словарь");
});

test("returned draft is a copy, not a mutable reference to stored state", () => {
  setSofiaDraftField("copy-a", "personality", "строгая");
  const copy = getSofiaDraft("copy-a");
  copy.personality = "изменено снаружи";
  assert.equal(getSofiaDraft("copy-a").personality, "строгая");
});
