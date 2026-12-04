import test from "node:test";
import assert from "node:assert/strict";
import { getPhonePlayerAgencyViolationRules } from "../src/phone.js";

test("phone replies cannot invent Max actions or dialogue", () => {
  const violations = getPhonePlayerAgencyViolationRules(
    "Макс обнял её и сказал, что согласен.",
    [{ speaker_type: "user", content: "Что ты сейчас делаешь?" }],
    []
  );
  assert.ok(violations.includes("named_player_action"));
  assert.ok(violations.includes("player_speech_attribution"));
});

test("phone replies cannot assign Max an unspoken internal state", () => {
  const violations = getPhonePlayerAgencyViolationRules(
    "Макс почувствовал ревность и понял, что ему страшно.",
    [{ speaker_type: "user", content: "Расскажи о своём вечере." }],
    []
  );
  assert.ok(violations.includes("unsupported_player_state"));
});

test("phone replies may refer to an action explicitly written by Max", () => {
  const violations = getPhonePlayerAgencyViolationRules(
    "Макс обнял её.",
    [{ speaker_type: "user", content: "Я обнял тебя, когда мы прощались." }],
    []
  );
  assert.equal(violations.includes("named_player_action"), false);
});

test("ordinary first-person phone dialogue is not blocked", () => {
  const violations = getPhonePlayerAgencyViolationRules(
    "Я сегодня задержалась на работе, а потом поехала домой.",
    [{ speaker_type: "user", content: "Как прошёл день?" }],
    []
  );
  assert.deepEqual(violations, []);
});
