import test from "node:test";
import assert from "node:assert/strict";
import { confirmPhoneContinuityWrite, confirmPhoneHandoffWrite, confirmPhonePendingWrite, usablePhoneContinuitySummary } from "../src/phone-continuity.js";

const row = { id: "call-1", continuity_summary: "Договорились встретиться в кафе.", continuity_pending_messages: 0 };
test("continuity advances only after the exact write is confirmed", () => {
  assert.equal(confirmPhoneContinuityWrite([row], row.id, row.continuity_summary), true);
  for (const rows of [[], null, {}, [row, row], [{...row,id:"call-2"}], [{...row,continuity_summary:"other"}], [{...row,continuity_pending_messages:6}]]) {
    assert.equal(confirmPhoneContinuityWrite(rows, row.id, row.continuity_summary), false);
  }
});

test("handoff requires a confirmed write for the exact active call and story", () => {
  const context = "[phone_story_handoff:s1]";
  const row = { id: "c1", story_id: "s1", status: "active", context };
  assert.equal(confirmPhoneHandoffWrite([row], "c1", "s1", context), true);
  for (const rows of [[], null, [row,row], [{...row,id:"c2"}], [{...row,story_id:"s2"}], [{...row,status:"completed"}], [{...row,context:"wrong"}]]) {
    assert.equal(confirmPhoneHandoffWrite(rows, "c1", "s1", context), false);
  }
});
test("counter writes cannot be confirmed by empty or mismatched rows", () => {
  assert.equal(confirmPhonePendingWrite([{id:"c",continuity_pending_messages:2}], "c", 2), true);
  assert.equal(confirmPhonePendingWrite([], "c", 2), false);
  assert.equal(confirmPhonePendingWrite([{id:"c",continuity_pending_messages:1}], "c", 2), false);
});
test("truncated or unusable summaries never clear pending raw dialogue", () => {
  const completion = (content, finish_reason) => ({choices:[{message:{content},finish_reason}]});
  assert.equal(usablePhoneContinuitySummary(completion("Meet at noon", "stop")), "Meet at noon");
  for (const [content, reason] of [["partial","length"],["blocked","content_filter"],["NONE","stop"],["x".repeat(6501),"stop"],["","stop"]]) {
    assert.equal(usablePhoneContinuitySummary(completion(content,reason)), "");
  }
});
