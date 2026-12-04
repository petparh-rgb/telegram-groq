import assert from "node:assert/strict";
import test from "node:test";
import {
  RELATIONSHIP_METRICS,
  parseRelationshipMetricInput,
  buildRelationshipMetricPatch,
} from "../src/relationship-controls.js";

test("relationship metric parser accepts only integer values from 0 to 100", () => {
  assert.deepEqual(parseRelationshipMetricInput("0"), { mode: "manual", value: 0 });
  assert.deepEqual(parseRelationshipMetricInput("100"), { mode: "manual", value: 100 });
  assert.deepEqual(parseRelationshipMetricInput(" 42 "), { mode: "manual", value: 42 });
  for (const invalid of ["-1", "101", "4.5", "abc", "", "1e2"]) {
    assert.equal(parseRelationshipMetricInput(invalid), null);
  }
});

test("relationship metric parser supports explicit return to automatic mode", () => {
  for (const value of ["авто", "Автоматически", "—", "-", "reset"]) {
    assert.deepEqual(parseRelationshipMetricInput(value), { mode: "automatic" });
  }
});

test("manual relationship patches affect only the selected metric and its manual flag", () => {
  assert.deepEqual(
    buildRelationshipMetricPatch("trust", { mode: "manual", value: 72 }),
    { trust: 72, trust_manual: true }
  );
  assert.deepEqual(
    buildRelationshipMetricPatch("sexual_attraction", { mode: "automatic" }),
    { sexual_attraction_manual: false }
  );
  assert.equal(buildRelationshipMetricPatch("unknown", { mode: "manual", value: 1 }), null);
  assert.equal(buildRelationshipMetricPatch("trust", { mode: "manual", value: 101 }), null);
  assert.deepEqual(Object.keys(RELATIONSHIP_METRICS), [
    "trust", "affection", "tension", "sexual_attraction",
  ]);
});
