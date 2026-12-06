import test from "node:test";
import assert from "node:assert/strict";
import { confirmPhoneContinuityWrite } from "../src/phone-continuity.js";

const row = { id: "call-1", continuity_summary: "Договорились встретиться в кафе.", continuity_pending_messages: 0 };
test("continuity advances only after the exact write is confirmed", () => {
  assert.equal(confirmPhoneContinuityWrite([row], row.id, row.continuity_summary), true);
  for (const rows of [[], null, {}, [row, row], [{...row,id:"call-2"}], [{...row,continuity_summary:"other"}], [{...row,continuity_pending_messages:6}]]) {
    assert.equal(confirmPhoneContinuityWrite(rows, row.id, row.continuity_summary), false);
  }
});
