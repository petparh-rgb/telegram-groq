import test from "node:test";
import assert from "node:assert/strict";
import { stripInternalPlannerText } from "../src/output-sanitizer.js";

test("removes internal character planning block without touching the actual reply", () => {
  const value = "ПЛАН ПЕРСОНАЖЕЙ:\\n- София должна возразить.\\n- Артём должен вмешаться.\\n\\nСофия нахмурилась и покачала головой.";
  assert.equal(stripInternalPlannerText(value), "София нахмурилась и покачала головой.");
});

test("removes a standalone internal planning heading", () => {
  assert.equal(stripInternalPlannerText("**ПЛАН ПЕРСОНАЖЕЙ:**\\n\\nСофия ответила."), "София ответила.");
});

test("leaves ordinary character replies unchanged", () => {
  const value = "София улыбнулась.\\n\\n— Я согласна.";
  assert.equal(stripInternalPlannerText(value), value);
});
