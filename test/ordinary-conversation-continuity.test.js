import test from "node:test";
import assert from "node:assert/strict";
import { buildOrdinaryConversationContinuityRules } from "../src/conversation-continuity.js";

test("ordinary conversations carry a shared rule for each participant's words and confirmed actions", () => {
  const rule = buildOrdinaryConversationContinuityRules({ adult_mode: false });
  assert.match(rule, /реплик и подтверждённых действий всех участников/);
  assert.match(rule, /в том числе собственных/);
  assert.match(rule, /кто что сказал, сделал и пообещал/);
  assert.match(rule, /Не придумывай за игрока/);
  assert.match(rule, /право на несогласие/);
});

test("shared ordinary rule is excluded from all other modes", () => {
  for (const story of [{ adult_mode: true }, {}, null, { adult_mode: null }]) {
    assert.equal(buildOrdinaryConversationContinuityRules(story), "");
  }
});
