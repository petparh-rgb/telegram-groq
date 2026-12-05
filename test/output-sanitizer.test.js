import test from "node:test";
import assert from "node:assert/strict";
import { stripInternalPlannerText } from "../src/output-sanitizer.js";

test("removes internal character planning block without touching the actual reply", () => {
  const value = ["ПЛАН ПЕРСОНАЖЕЙ:", "- София должна возразить.", "- Артём должен вмешаться.", "", "София нахмурилась и покачала головой."].join("\n");
  assert.equal(stripInternalPlannerText(value), "София нахмурилась и покачала головой.");
});

test("removes a standalone internal planning heading", () => {
  assert.equal(stripInternalPlannerText(["**ПЛАН ПЕРСОНАЖЕЙ:**", "", "София ответила."].join("\n")), "София ответила.");
});

test("leaves ordinary character replies unchanged", () => {
  const value = ["София улыбнулась.", "", "— Я согласна."].join("\n");
  assert.equal(stripInternalPlannerText(value), value);
});
