import test from "node:test";
import assert from "node:assert/strict";
import {
  hasExplicitCharacterInvitationIntent,
  resolveAuthorialArrivals,
} from "./story-arrivals.js";

const dmitry = {
  id: "dmitry-id",
  name: "Дмитрий",
  age: "30",
};

test("recognizes infinitive invitation wording", () => {
  assert.equal(hasExplicitCharacterInvitationIntent("Пора позвать Дмитрия"), true);
  assert.equal(hasExplicitCharacterInvitationIntent("Давай пригласим Дмитрия"), false);
  assert.equal(hasExplicitCharacterInvitationIntent("Добавь Дмитрия"), true);
});

test("recognizes an imperative authored arrival", () => {
  const result = resolveAuthorialArrivals("*заходи, Дмитрий*", [dmitry]);
  assert.equal(result.characters.length, 1);
  assert.equal(result.characters[0].id, "dmitry-id");
});

test("does not treat a mere character mention as an invitation", () => {
  assert.equal(hasExplicitCharacterInvitationIntent("Дмитрий обычно приходит позже"), false);
  assert.equal(resolveAuthorialArrivals("Дмитрий обычно приходит позже", [dmitry]).characters.length, 0);
});
