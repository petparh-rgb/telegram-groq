import test from "node:test";
import assert from "node:assert/strict";
import { getStoryOutputViolation, getPlayerAgencyViolationRules } from "../src/story-output-guard.js";

test("known relationship references are not rejected as invented Max relationship status", () => {
  const answer = "София спокойно сказала, что она девушка Макса, и продолжила разговор.";
  assert.equal(getStoryOutputViolation(answer, {
    characters: [{ name: "София" }],
    userInstruction: "Продолжи разговор.",
  }), null);
});

test("a user-authored Max action does not whitelist an additional invented action", () => {
  const answer = "Макс поднял стакан и поцеловал Софию.";
  const violation = getStoryOutputViolation(answer, {
    characters: [{ name: "София" }],
    userInstruction: "Макс поднял стакан.",
  });
  assert.equal(violation?.type, "player_agency");
  assert.ok(violation.rules.includes("named_player_action"));
});

test("an action explicitly supplied by the user remains allowed", () => {
  assert.equal(getStoryOutputViolation("Макс поднял стакан.", {
    userInstruction: "Макс поднял стакан.",
  }), null);
});

test("first-person user-authored action can be rendered as Max without authoring new action", () => {
  assert.equal(getStoryOutputViolation("Макс поднял стакан.", {
    userInstruction: "Я поднял стакан.",
  }), null);
});

test("a user-authored Max state does not whitelist a different state", () => {
  const violation = getStoryOutputViolation("Макс радуется.", {
    userInstruction: "Макс не ревнует.",
  });
  assert.equal(violation?.type, "player_agency");
  assert.ok(violation.rules.includes("unsupported_player_state"));
});

test("a character's quoted speculation about Max is not treated as Max's state", () => {
  const answer = "Артём усмехнулся: «Макс наверняка согласится».";
  assert.deepEqual(getPlayerAgencyViolationRules(answer, "Макс", "", "Продолжи сцену."), []);
});

test("a Max dialogue line is allowed only when its text was supplied by the user", () => {
  assert.deepEqual(getPlayerAgencyViolationRules("Макс: Привет.", "Макс", "", "Макс: Привет."), []);
  assert.ok(getPlayerAgencyViolationRules("Макс: Я согласен.", "Макс", "", "Продолжи сцену.")
    .includes("player_speech_attribution"));
});

test("a question to Max does not assign an answer or internal state", () => {
  assert.deepEqual(getPlayerAgencyViolationRules("София спросила: «Макс, ты ревнуешь?».", "Макс", "", "Продолжи сцену."), []);
});

test("another character's action in the same sentence is not attributed to Max", () => {
  assert.equal(getStoryOutputViolation("Макс поднял стакан, а София улыбнулась.", {
    characters: [{ name: "София" }],
    userInstruction: "Макс поднял стакан.",
  }), null);
});

test("an explicitly supplied negative Max state remains allowed", () => {
  assert.equal(getStoryOutputViolation("Макс не ревнует.", {
    userInstruction: "Макс не ревнует.",
  }), null);
});
