import test from "node:test";
import assert from "node:assert/strict";
import { buildRelationshipSettingsContext, getDefaultRelationshipContext } from "../src/relationship-defaults.js";

test("global relationship context defaults to the current open relationship agreement", () => {
  const context = buildRelationshipSettingsContext();
  assert.match(context, /Свободные отношения/);
  assert.match(context, /во всех историях, телефонных разговорах/);
});

test("monogamous mode is explicit and does not invent past events", () => {
  const context = buildRelationshipSettingsContext({ relationship_mode: "monogamous" });
  assert.match(context, /Моногамные отношения/);
  assert.match(context, /Не придумывай факты измены/);
});

test("manual rules are included with priority over the selected mode", () => {
  const context = buildRelationshipSettingsContext({
    relationship_mode: "open",
    custom_rules: "Не обсуждать бывших партнёров без вопроса Макса.",
  });
  assert.match(context, /РУЧНЫЕ ПРАВИЛА/);
  assert.match(context, /Не обсуждать бывших партнёров/);
  assert.match(context, /имеют приоритет/);
  assert.ok(buildRelationshipSettingsContext({ custom_rules: "x".repeat(4000) }).includes("x".repeat(3000)));
});

test("manual rules are limited to 3000 characters", () => {
  const context = buildRelationshipSettingsContext({ custom_rules: "x".repeat(4000) });
  assert.equal((context.match(/x/g) || []).length, 3000);
});

test("Sofia remains Max's girlfriend without inventing specific shared events", () => {
  const context = getDefaultRelationshipContext("София");
  assert.match(context, /девушка Макса/);
  assert.match(context, /Не выдумывай конкретные прошлые свидания/);
});

test("other characters do not inherit Sofia's default girlfriend role", () => {
  assert.equal(getDefaultRelationshipContext("Алина"), "");
});
