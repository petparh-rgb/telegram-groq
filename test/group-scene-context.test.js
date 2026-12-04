import test from "node:test";
import assert from "node:assert/strict";
import { formatGroupSceneCharacterContexts } from "../src/group-scene.js";
import { buildRelationshipSettingsContext } from "../src/relationship-defaults.js";
import { buildProfanityContext } from "../src/profanity.js";

test("unified group scene context excludes private persona, memories, secrets, and phone calls", () => {
  const formatted = formatGroupSceneCharacterContexts([{
    character: {
      id: "sofia",
      name: "София",
      age: 28,
      gender: "женский",
      personality: "Самостоятельная и ироничная",
      speech_style: "Короткая резкая речь",
      profession: "Врач",
      relationship: "Частное отношение Макса",
      attraction_preferences: "Частные предпочтения",
      secrets: "Секретный факт Софии",
      backstory: "Личная биография Софии",
    },
    memories: ["Секретное воспоминание"],
    longTermMemories: ["Личная долгосрочная память"],
    worldContext: "Частное событие за кадром",
    privatePhoneContext: "Содержание личного звонка",
    relationships: ["Частное отношение к другому персонажу"],
    archivedFacts: "Частный архивный факт",
    profanityContext: "Индивидуальный стиль речи",
  }], 3000, { includePrivateContext: false });

  assert.match(formatted, /Самостоятельная и ироничная/);
  assert.match(formatted, /Короткая резкая речь/);
  assert.match(formatted, /Врач/);
  for (const privateFact of [
    "Частное отношение Макса",
    "Частные предпочтения",
    "Секретный факт Софии",
    "Личная биография Софии",
    "Секретное воспоминание",
    "Личная долгосрочная память",
    "Частное событие за кадром",
    "Содержание личного звонка",
    "Частное отношение к другому персонажу",
    "Частный архивный факт",
    "Только с Максом ты — властная госпожа",
  ]) {
    assert.equal(formatted.includes(privateFact), false, privateFact);
  }
});

test("group context retains each character's individual speech and strong profanity rules", () => {
  const characters = [
    { id: "sofia", name: "София", age: 28, personality: "Самостоятельная", speech_style: "Резкая и ироничная", attraction_preferences: "Собственные предпочтения Софии" },
    { id: "dmitry", name: "Дмитрий", age: 30, personality: "Напористый", speech_style: "Грубая манера", attraction_preferences: "Собственные предпочтения Дмитрия" },
    { id: "artyom", name: "Артём", age: 31, personality: "Уверенный", speech_style: "Резкий", attraction_preferences: "Собственные предпочтения Артёма" },
  ];
  const additionalCharacters = ["Виктория", "Дарья", "Илья", "Анна"].map((name, index) => ({
    id: "extra-" + index,
    name,
    age: 27,
    personality: "Самостоятельный характер",
    speech_style: "Индивидуальная речь",
    attraction_preferences: "Персональные предпочтения " + name,
  }));
  const allCharacters = [...characters, ...additionalCharacters];
  const contexts = allCharacters.map((character) => ({
    character,
    profanityContext: buildProfanityContext(character, true, "strong").slice(0, 560),
  }));
  const formatted = formatGroupSceneCharacterContexts(contexts, 12600);
  const blocks = formatted.split("===== НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: ").slice(1);
  assert.equal(blocks.length, 7);
  for (const character of allCharacters) {
    const block = blocks.find((item) => item.startsWith(character.name + " [ID: " + character.id + "]"));
    assert.ok(block, "missing context block for " + character.name);
    assert.ok(block.includes(character.attraction_preferences), "preferences were clipped for " + character.name);
    assert.ok(block.includes("Выбранный пользователем уровень ненормативной лексики: жёсткий."), "profanity level was clipped for " + character.name);
  }
  assert.match(formatted, /НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: София/);
  assert.match(formatted, /НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: Дмитрий/);
  assert.match(formatted, /НАЧАЛО ЛИЧНОГО КОНТЕКСТА ПЕРСОНАЖА: Артём/);
});

test("custom relationship rules can define Max's fixed relationship role without authorizing actions", () => {
  const context = buildRelationshipSettingsContext({
    relationship_mode: "custom",
    custom_rules: "Постоянная роль Макса в отношениях с Софией: заданная пользователем роль.",
  }, "София");
  assert.match(context, /воспринимай это как заранее установленный факт мира/);
  assert.match(context, /Постоянная роль Макса в отношениях с Софией/);
  assert.match(context, /не разрешение сочинять за Макса действия/);
  assert.match(context, /приоритет всегда у ручных договорённостей/);
  assert.match(context, /Числа описывают интенсивность отдельных эмоций/);
});

test("strong profanity level is not silently downgraded in character prompt context", () => {
  const context = buildProfanityContext({ name: "София", speech_style: "Резкая" }, true, "strong");
  assert.match(context, /уровень ненормативной лексики: жёсткий/);
  assert.match(context, /Словарь-подсказка соответствующего уровня/);
});


test("group scene character errors preserve provider diagnostics and identify the failing character", async () => {
  const { annotateGroupSceneCharacterError } = await import("../src/group-scene.js");
  const providerError = new Error("provider chain exhausted");
  providerError.providerDiagnostics = [{ provider: "sensenova", outcome: "failed" }];
  const annotatedProviderError = annotateGroupSceneCharacterError(providerError, "София", "required_fallback");
  assert.equal(annotatedProviderError.groupSceneStage, "provider");
  assert.equal(annotatedProviderError.groupSceneCharacterName, "София");
  assert.equal(annotatedProviderError.groupScenePhase, "required_fallback");
  assert.equal(annotatedProviderError.providerDiagnostics, providerError.providerDiagnostics);

  const generationError = annotateGroupSceneCharacterError(new Error("empty response"), "Артём", "primary_reply");
  assert.equal(generationError.groupSceneStage, "generation");
  assert.equal(generationError.groupSceneCharacterName, "Артём");
  assert.equal(generationError.groupScenePhase, "primary_reply");

  const plainError = annotateGroupSceneCharacterError({
    message: "provider chain exhausted",
    providerDiagnostics: [{ provider: "groq", outcome: "failed" }],
  }, "София", "primary_reply");
  assert.equal(plainError.groupSceneStage, "provider");
  assert.equal(plainError.groupSceneCharacterName, "София");
  assert.equal(plainError.groupScenePhase, "primary_reply");
  assert.equal(plainError.providerDiagnostics[0].provider, "groq");
});
