import test from "node:test";
import assert from "node:assert/strict";
import { findDeliveryDuplicate, hasForeignSpeakerHeading } from "../src/reply-delivery-guard.js";

test("detects repeated short but substantial sentences inside a reply", () => {
  assert.equal(findDeliveryDuplicate("Я уже закрыла дверь. Я уже закрыла дверь!"), "repeated_segment");
});
test("normalizes exact duplicate replies across characters", () => {
  assert.equal(findDeliveryDuplicate("Ёлка уже стоит здесь!", ["елка уже стоит здесь."]), "repeated_reply");
});
test("normalizes invisible characters and full-width punctuation", () => {
  assert.equal(findDeliveryDuplicate("Я уже\u200B купила билеты！", ["Я уже купила билеты."]), "repeated_reply");
});
test("allows short acknowledgements and genuinely extended replies", () => {
  assert.equal(findDeliveryDuplicate("Да.", ["Да."]), null);
  assert.equal(findDeliveryDuplicate("Я уже купила билеты. Поезд отправляется завтра.", ["Я уже купила билеты."]), null);
});
test("recognizes plain and formatted foreign speaker headings", () => {
  for (const line of ["Анна: Привет", "**Анна:** Привет", "**Анна**: Привет", "- Анна: Привет", "> **Анна:** Привет", "1. _Анна_: Привет"]) {
    assert.equal(hasForeignSpeakerHeading(line, "София", ["Анна", "Макс"]), true, line);
  }
});
test("does not confuse own headings or ordinary mentions with foreign speakers", () => {
  assert.equal(hasForeignSpeakerHeading("**София:** Я видела Анну.\nАнна пришла вчера.", "София", ["Анна"]), false);
  assert.equal(hasForeignSpeakerHeading("Я спросила Анну: как дела?", "София", ["Анна"]), false);
});
test("literal names with punctuation and Cyrillic variants are recognized", () => {
  assert.equal(hasForeignSpeakerHeading("**Анна (VIP)**: Привет", "София", ["Анна (VIP)"]), true);
  assert.equal(hasForeignSpeakerHeading("АРТЁМ: Привет", "София", ["Артем"]), true);
});

test("recognizes repeated segments with full-width punctuation and semicolons",()=>{
  assert.equal(findDeliveryDuplicate("Я уже закрыла дверь！Я уже закрыла дверь！"),"repeated_segment");
  assert.equal(findDeliveryDuplicate("Я уже закрыла дверь; я уже закрыла дверь."),"repeated_segment");
});
test("exact duplicated unpunctuated block is withheld without rejecting ordinary echoes",()=>{
  const phrase="Я оставила ключи на столе рядом с книгой";
  assert.equal(findDeliveryDuplicate(phrase+" "+phrase),"repeated_segment");
  assert.equal(findDeliveryDuplicate("да да да да"),null);
  assert.equal(findDeliveryDuplicate("Я оставила ключи на столе и забрала книгу"),null);
});
