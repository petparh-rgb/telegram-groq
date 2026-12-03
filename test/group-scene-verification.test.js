import test from "node:test";
import assert from "node:assert/strict";
import { parseGroupSceneVerificationResponse } from "../src/group-scene-verification.js";

test("accepts the exact ACCEPT verdict with surrounding whitespace", () => {
  assert.deepEqual(parseGroupSceneVerificationResponse("  ACCEPT.  "), {
    accepted: true,
    responseFormatValid: true,
    reasonCode: null,
    explanation: "",
  });
});

test("accepts a Markdown-fenced verdict and a spaced rejection code", () => {
  assert.equal(parseGroupSceneVerificationResponse("```text\nREJECT: PLAYER_AGENCY | неподтверждённое действие\n```").reasonCode, "PLAYER_AGENCY");
  assert.equal(parseGroupSceneVerificationResponse("REJECT : SAFETY | причина").reasonCode, "SAFETY");
  assert.equal(parseGroupSceneVerificationResponse("**ACCEPT**").accepted, true);
  assert.equal(parseGroupSceneVerificationResponse("`ACCEPT`").accepted, true);
});

test("normalizes multiline rejection explanations without losing the category", () => {
  const result = parseGroupSceneVerificationResponse("REJECT: SCENE_CONSISTENCY | факт A\nпротиворечит факту B");
  assert.equal(result.responseFormatValid, true);
  assert.equal(result.reasonCode, "SCENE_CONSISTENCY");
  assert.equal(result.explanation, "факт A противоречит факту B");
});

test("keeps OTHER distinct from malformed or missing categories", () => {
  assert.equal(parseGroupSceneVerificationResponse("REJECT: OTHER | общая причина").reasonCode, "OTHER");
  assert.equal(parseGroupSceneVerificationResponse("REJECT").responseFormatValid, false);
  assert.equal(parseGroupSceneVerificationResponse("REJECT: UNKNOWN | причина").responseFormatValid, false);
});

test("rejects empty, explanatory, and unrelated model output", () => {
  for (const value of ["", "Не могу проверить", "ACCEPT\nДополнительный текст", "REJECT:"]) {
    assert.equal(parseGroupSceneVerificationResponse(value).responseFormatValid, false);
  }
});
