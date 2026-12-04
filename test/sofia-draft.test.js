// Regression coverage for the isolated Sofia draft editor.
import test from "node:test";
import assert from "node:assert/strict";
import {
  getSofiaDraft,
  setSofiaDraftField,
  importSofiaDraft,
  exportSofiaDraft,
  getSofiaDraftFields,
  getSofiaActiveDraft,
  setSofiaActiveDraft,
  getSofiaActiveDraftContext,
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


test("applying a draft creates a separate active snapshot until explicitly reapplied", () => {
  setSofiaDraftField("active-a", "personality", "Инициативная и прямолинейная.");
  setSofiaActiveDraft("active-a", getSofiaDraft("active-a"));
  setSofiaDraftField("active-a", "personality", "Новый черновик.");
  assert.equal(getSofiaActiveDraft("active-a").personality, "Инициативная и прямолинейная.");
  assert.match(getSofiaActiveDraftContext("active-a", "София"), /Инициативная и прямолинейная/);
  assert.doesNotMatch(getSofiaActiveDraftContext("active-a", "София"), /Новый черновик/);
});

test("active Sofia instructions are character-specific and can be disabled", () => {
  setSofiaActiveDraft("active-b", { speech_style: "Говорит коротко и резко." });
  assert.match(getSofiaActiveDraftContext("active-b", "СОФИЯ"), /Говорит коротко и резко/);
  assert.equal(getSofiaActiveDraftContext("active-b", "Алина"), "");
  setSofiaActiveDraft("active-b", null);
  assert.equal(getSofiaActiveDraft("active-b"), null);
  assert.equal(getSofiaActiveDraftContext("active-b", "София"), "");
});

test("active Sofia draft rejects oversized combined instructions instead of silently truncating", () => {
  assert.throws(() => setSofiaActiveDraft("active-limit", {
    personality: "x".repeat(3500),
    speech_style: "y".repeat(3500),
    relationship_rules: "z".repeat(3500),
    additional: "w".repeat(2000),
  }), /12000/);
});
