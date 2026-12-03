import test from "node:test";
import assert from "node:assert/strict";
import { formatGroupSceneCharacterContexts } from "../src/group-scene.js";
import { buildRelationshipSettingsContext } from "../src/relationship-defaults.js";
import { buildProfanityContext } from "../src/profanity.js";

test("group context retains each character's individual speech and strong profanity rules", () => {
  const characters = [
    { id: "sofia", name: "София", age: 28, personality: "Самостоятельная", speech_style: "Резкая и ироничная", attraction_preferences: "Собственные предпочтения Софии" },
    { id: "dmitry", name: "Дмитрий", age: 30, personality: "Напористый", speech_style: "Грубая манера", attraction_preferences: "Собственные предпочтения Дмитрия" },
    { id: "artyom", name: "Артём", age: 31, personality: "Уверенный", speech_style: "Резкий", attraction_preferences: "Собственные предпочтения Артёма" },
  ];
  const contexts = characters.map((character) => ({
    character,
    profanityContext: buildProfanityContext(character, true, "strong"),
  }));
  const formatted = formatGroupSceneCharacterContexts(contexts, 9000);
  for (const character of characters) {
    assert.ok(formatted.includes(character.name));
    assert.ok(formatted.includes(character.attraction_preferences));
    assert.ok(formatted.includes("Выбранный пользователем уровень ненормативной лексики: жёсткий."));
  }
  assert.match(formatted, /НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: София/);
  assert.match(formatted, /НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: Дмитрий/);
  assert.match(formatted, /НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: Артём/);
});

test("custom relationship rules can define Max's fixed relationship role without authorizing actions", () => {
  const context = buildRelationshipSettingsContext({
    relationship_mode: "custom",
    custom_rules: "Постоянная роль Макса в отношениях с Софией: заданная пользователем роль.",
  });
  assert.match(context, /воспринимай это как заранее установленный факт мира/);
  assert.match(context, /Постоянная роль Макса в отношениях с Софией/);
  assert.match(context, /не разрешение сочинять за Макса действия/);
});

test("strong profanity level is not silently downgraded in character prompt context", () => {
  const context = buildProfanityContext({ name: "София", speech_style: "Резкая" }, true, "strong");
  assert.match(context, /уровень ненормативной лексики: жёсткий/);
  assert.match(context, /Словарь-подсказка соответствующего уровня/);
});
