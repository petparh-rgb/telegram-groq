import test from "node:test";
import assert from "node:assert/strict";
import { getAuthorialArrivalSegments, resolveAuthorialArrivals, hasExplicitCharacterInvitationIntent } from "../src/story-arrivals.js";

const dmitry = { id: "dmitry", name: "Дмитрий", age: 30 };
const artem = { id: "artem", name: "Артём", age: 31 };
const sofia = { id: "sofia", name: "София", age: 28 };

test("single-star arrival by character name is detected and resolved", () => {
  const result = resolveAuthorialArrivals("*Приезжает Дмитрий*", [dmitry, artem]);
  assert.deepEqual(result.segments, ["Приезжает Дмитрий"]);
  assert.deepEqual(result.characters.map((item) => item.id), ["dmitry"]);
});

test("single-star arrival supports an @name mention", () => {
  const result = resolveAuthorialArrivals("*приезжает @дмитрий*", [dmitry, artem]);
  assert.deepEqual(result.characters.map((item) => item.id), ["dmitry"]);
});

test("arrival verbs with ё are recognized", () => {
  assert.deepEqual(
    resolveAuthorialArrivals("*Артём вошёл в комнату*", [artem]).characters.map((item) => item.id),
    ["artem"]
  );
});

test("arrival can be described before or after the character name", () => {
  assert.deepEqual(
    resolveAuthorialArrivals("*Дмитрий приезжает на кухню*", [dmitry]).characters.map((item) => item.id),
    ["dmitry"]
  );
});

test("only star-delimited authorial events add arrivals", () => {
  assert.deepEqual(getAuthorialArrivalSegments("Дмитрий приезжает на кухню."), []);
  assert.deepEqual(getAuthorialArrivalSegments("*София улыбается Дмитрию*"), []);
  assert.deepEqual(resolveAuthorialArrivals("*Дмитрий приезжает*", [dmitry]).characters.map((item) => item.id), ["dmitry"]);
});

test("multiple characters arriving in one authorial event are resolved once each", () => {
  const result = resolveAuthorialArrivals("*Приезжают Дмитрий и Артём*", [dmitry, artem, sofia]);
  assert.deepEqual(result.characters.map((item) => item.id).sort(), ["artem", "dmitry"]);
});

test("full character name disambiguates a shared first name", () => {
  const result = resolveAuthorialArrivals("*Приезжает Анна Иванова*", [
    { id: "anna-a", name: "Анна Иванова", age: 30 },
    { id: "anna-b", name: "Анна Петрова", age: 31 },
  ]);
  assert.deepEqual(result.characters.map((item) => item.id), ["anna-a"]);
  assert.deepEqual(result.ambiguous, []);
});

test("ambiguous first names are reported rather than choosing an arbitrary character", () => {
  const result = resolveAuthorialArrivals("*Приезжает Анна*", [
    { id: "anna-a", name: "Анна Иванова" },
    { id: "anna-b", name: "Анна Петрова" },
  ]);
  assert.equal(result.characters.length, 0);
  assert.equal(result.ambiguous.length, 1);
});


test("hidden future directions are not treated as spoken invitations or actual arrivals", () => {
  assert.equal(hasExplicitCharacterInvitationIntent("*Пригласи Дмитрия.*"), false);
  assert.equal(hasExplicitCharacterInvitationIntent("Позови Софию. *Артём не слышит разговор.*"), true);
  assert.deepEqual(getAuthorialArrivalSegments("**Пусть Дмитрий приходит позже.**"), []);
  assert.deepEqual(getAuthorialArrivalSegments("*Дмитрий не приходит.*"), []);
});
