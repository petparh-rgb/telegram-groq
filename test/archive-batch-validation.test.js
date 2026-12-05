import test from "node:test";
import assert from "node:assert/strict";
import { validateArchiveBatchResult } from "../src/fact-archive.js";

test("rejects fully discarded extraction without treating it as empty", () => {
  assert.throws(() => validateArchiveBatchResult([{fact:"A meeting"}], []), /failed source validation/);
});
test("allows legitimately empty extraction", () => {
  assert.deepEqual(validateArchiveBatchResult([], []), []);
});
test("keeps validated facts and rejects invalid response shapes", () => {
  const valid = [{fact:"A meeting",source_message_ids:["1"]}];
  assert.equal(validateArchiveBatchResult(valid, valid), valid);
  assert.throws(() => validateArchiveBatchResult(null, []), /Invalid archive batch/);
});
