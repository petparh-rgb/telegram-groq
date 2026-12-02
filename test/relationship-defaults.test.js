import test from "node:test";
import assert from "node:assert/strict";
import { getDefaultRelationshipContext } from "../src/relationship-defaults.js";

test("Sofia is Max's default girlfriend in every story and phone conversation", () => {
  const context = getDefaultRelationshipContext("София", "Макс");
  assert.match(context, /девушка Макса/);
  assert.match(context, /во всех историях и телефонных разговорах/);
  assert.match(context, /не разрешение выдумывать конкретные прошлые/);
  assert.match(context, /свободные и открытые/);
  assert.match(context, /без сексуальной исключительности/);
  assert.match(context, /вправе по взаимному пониманию/);
  assert.match(context, /не считается изменой/);
  assert.match(context, /взаимное согласие/);
});

test("default girlfriend status is not applied to other characters", () => {
  for (const name of ["Алина", "Анна", "Виктория", "Дарья", "Сюзи", "Влад"]) {
    assert.equal(getDefaultRelationshipContext(name), "");
  }
});

test("Sofia matching is case and whitespace insensitive", () => {
  assert.notEqual(getDefaultRelationshipContext("  СОФИЯ  "), "");
});
