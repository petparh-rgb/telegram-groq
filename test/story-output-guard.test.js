import test from "node:test";
import assert from "node:assert/strict";
import { hasCorruptedUnicode, getPlayerAgencyViolationRules as validateDirectAddress } from "../src/story-output-guard.js";

test("rejects accidental CJK characters in Russian story output", () => {
  assert.equal(hasCorruptedUnicode("лежит в моем обнаженном腕е"), true);
});

test("rejects words with mixed Cyrillic and Latin letters", () => {
  assert.equal(hasCorruptedUnicode('остановимся в отеле "Мелodia"'), true);
});

test("does not reject ordinary Russian text or standalone foreign names", () => {
  assert.equal(hasCorruptedUnicode("Давай остановимся в отеле «Мелодия»."), false);
  assert.equal(hasCorruptedUnicode("Отель Melody расположен рядом."), false);
  assert.equal(hasCorruptedUnicode("Макс, спроси у Артёма."), false);
});

test("handles empty and non-string values safely", () => {
  assert.equal(hasCorruptedUnicode(""), false);
  assert.equal(hasCorruptedUnicode(null), false);
});


test("allows off-scene character mentions but rejects their physical entrance", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const scene = "София и Макс находятся вдвоём в кафе. Артёма в этой сцене нет.";
  const characters = [{ name: "София" }, { name: "Артём" }];
  assert.equal(
    getStoryOutputViolation("София говорит Максу об Артёме. Они иногда видятся.", { scene, characters }),
    null
  );
  assert.deepEqual(
    getStoryOutputViolation("В кафе вошёл Артём и сел рядом с ними.", { scene, characters }),
    { type: "absent_character_presence", names: ["Артём"] }
  );
  assert.deepEqual(
    getStoryOutputViolation("Артём: Привет, ребята.", { scene, characters }),
    { type: "absent_character_presence", names: ["Артём"] }
  );
});

test("rejects unexpected English fragments in Russian story output", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  assert.deepEqual(
    getStoryOutputViolation("Она чувствует его tighter.", { referenceText: "София и Макс в кафе" }),
    { type: "unexpected_latin", words: ["tighter"] }
  );
});

test("rejects actions invented for the player", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  assert.deepEqual(
    getStoryOutputViolation("София улыбнулась, когда Макс обнял её.", {
      playerName: "Макс",
      scene: "София и Макс находятся вдвоём в кафе."
    }),
    { type: "player_agency", rules: ["named_player_action"] }
  );
});


test("rejects invented player actions, thoughts, dialogue, and relationship labels", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const scene = "София, Артём и Макс находятся в отеле.";
  for (const answer of [
    "Макс улыбнулся, наблюдая за ними.",
    "Макс понимал, что София любит Артёма.",
    "Макс: Отлично, друзья!",
    "Роль Макса как любовника была только временной."
  ]) {
    assert.equal(
      getStoryOutputViolation(answer, { scene, playerName: "Макс" })?.type,
      "player_agency",
      answer
    );
  }
  assert.equal(
    getStoryOutputViolation("Его роль кукольного любовника была только временной.", {
      scene,
      playerName: "Макс"
    }),
    null,
    "An ambiguous possessive pronoun must not be assumed to refer to the player."
  );
});

test("allows a player action explicitly supplied in the latest user message", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const instruction = "Макс поднял стакан и предложил тост.";
  assert.equal(
    getStoryOutputViolation("Макс поднял стакан.", {
      scene: "София и Макс в отеле.",
      playerName: "Макс",
      userInstruction: instruction
    }),
    null
  );
});

test("does not mistake actions of another named character for player actions", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  assert.equal(
    getStoryOutputViolation("Артём обнял Софию и тихо ответил ей.", {
      scene: "София, Артём и Макс находятся в отеле.",
      playerName: "Макс"
    }),
    null
  );
});


test("rejects feelings and consent invented for the player through indirect pronouns", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const ambiguousSample = "София смотрит на Макса, пытаясь успокоить его, и продолжает помогать Артёму, чувствуя его ревность.";
  assert.equal(getStoryOutputViolation(ambiguousSample, { playerName: "Макс" }), null);
  for (const answer of [
    "Макс готов наблюдать за ними.",
    "Макс согласен и наслаждается происходящим.",
    "Макс ревнует Софию к Артёму.",
    "София понимает, что Макс хочет, чтобы она осталась с Артёмом."
  ]) {
    assert.equal(
      getStoryOutputViolation(answer, { playerName: "Макс" })?.type,
      "player_agency",
      answer
    );
  }
});

test("allows characters to ask the player about feelings or consent without deciding for him", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  for (const answer of [
    "Артём спрашивает Макса: «Ты ревнуешь?»",
    "София смотрит на Макса: «Ты согласен, если я проведу вечер с Артёмом?»",
    "Артём усмехается: «Ты готов наблюдать или предпочитаешь уйти?»"
  ]) {
    assert.equal(
      getStoryOutputViolation(answer, { playerName: "Макс" }),
      null,
      answer
    );
  }
});

test("allows player feelings and actions explicitly stated by the user", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const instruction = "Макс сказал, что ревнует, но согласен остаться.";
  assert.equal(
    getStoryOutputViolation("Макс ревнует, но остаётся рядом.", {
      playerName: "Макс",
      userInstruction: instruction
    }),
    null
  );
});

test("does not attribute another character's state or action to Max merely because his name appears nearby", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  for (const answer of [
    "София смотрит на Макса, а Артём ревнует её к нему.",
    "Артём спрашивает Макса, почему тот молчит.",
    "Артём говорит Максу, что сам ревнует Софию.",
    "Артём обнимает Софию, пока она смотрит на Макса."
  ]) {
    assert.equal(
      getStoryOutputViolation(answer, { playerName: "Макс" }),
      null,
      answer
    );
  }
});


test("rejects inline dialogue, speech attributions, and participial actions invented for the player", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const sample = "— Я не против, — отвечает Макс, не отводя взгляд от Софии. — Артём, ты уверен, что сможешь удовлетворить Софию? — Макс спрашивает, не отводя взгляд от Софии. Макс говорит это с улыбкой. Макс добавляет, чувствуя, как София сжимает его руку. Макс подчеркивает это, глядя на Артёма.";
  assert.deepEqual(
    getStoryOutputViolation(sample, {
      playerName: "Макс",
      scene: "София, Артём и Макс находятся в комнате."
    })?.type,
    "player_agency"
  );
  for (const answer of [
    "Артём отвечает Максу и спрашивает, готов ли тот.",
    "София говорит, что Макс может сам решить.",
    "Артём смотрит на Макса, не отводя взгляда."
  ]) {
    assert.equal(
      getStoryOutputViolation(answer, { playerName: "Макс" }),
      null,
      answer
    );
  }
});

test("allows a character's interpretation of Max's feelings but rejects direct narrator attribution", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  assert.equal(
    getStoryOutputViolation("София успокаивает Макса, чувствуя его ревность.", { playerName: "Макс" }),
    null
  );
  assert.deepEqual(
    getStoryOutputViolation("Макс испытывает ревность к Артёму.", { playerName: "Макс" }),
    { type: "player_agency", rules: ["unsupported_player_state"] }
  );
});


test("reports the exact deterministic player-agency rule without weakening the guard", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  assert.deepEqual(
    getStoryOutputViolation("Макс: Я согласен.", { playerName: "Макс" }),
    { type: "player_agency", rules: ["named_player_dialogue"] }
  );
  assert.deepEqual(
    getStoryOutputViolation("Макс понимает её решение.", { playerName: "Макс" }),
    { type: "player_agency", rules: ["unsupported_player_state"] }
  );
  assert.equal(
    getStoryOutputViolation("София спрашивает Макса, согласен ли он.", { playerName: "Макс" }),
    null
  );
});


test("does not treat a character's quoted or attributed claim about Max as narrator state", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  for (const answer of [
    "София говорит Максу: «Макс ревнует меня к Артёму».",
    "София сказала, что Макс ревнует её к Артёму.",
    "— Макс ревнует, — усмехнулась София."
  ]) {
    assert.equal(
      getStoryOutputViolation(answer, { playerName: "Макс" }),
      null,
      answer
    );
  }
  assert.deepEqual(
    getStoryOutputViolation("Макс ревнует Софию к Артёму.", { playerName: "Макс" }),
    { type: "player_agency", rules: ["unsupported_player_state"] }
  );
});

test("rejects invented aliases that rename Max or another character", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const characters = [
    { id: "sofia", name: "София" },
    { id: "dmitry", name: "Дмитрий" },
    { id: "artem", name: "Артём" },
    { id: "suzy", name: "Сюзи" },
  ];
  assert.deepEqual(
    getStoryOutputViolation("Алексей (Макс) и Дерекс (Дмитрий) вошли в комнату.", { characters }),
    { type: "character_identity", names: ["Алексей → Макс", "Дерекс → Дмитрий"] }
  );
});

test("allows canonical names and explicitly approved character nicknames", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const characters = [
    { id: "dmitry", name: "Дмитрий" },
    { id: "suzy", name: "Сюзи" },
    { id: "artem", name: "Артём" },
  ];
  for (const answer of [
    "Дима (Дмитрий) уже приехал.",
    "Сьюзи (Сюзи) позвонила Артёму.",
    "Макс и Дмитрий обсуждают планы."
  ]) {
    assert.equal(getStoryOutputViolation(answer, { characters }), null, answer);
  }
});

test("rejects speaker labels for people outside the registered character roster", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  const characters = [
    { id: "sofia", name: "София" },
    { id: "dmitry", name: "Дмитрий" },
    { id: "suzy", name: "Сюзи" },
  ];
  assert.deepEqual(
    getStoryOutputViolation("Алексей: Я уже здесь.", { characters }),
    { type: "unknown_character_identity", names: ["Алексей"] }
  );
  assert.equal(
    getStoryOutputViolation("Дима: Я уже здесь.", { characters }),
    null
  );
  assert.equal(
    getStoryOutputViolation("Важно: София уже здесь.", { characters }),
    null
  );
});

test("allows a speaker explicitly introduced by the user even if not in the cast", async () => {
  const { getStoryOutputViolation } = await import("../src/story-output-guard.js");
  assert.equal(
    getStoryOutputViolation("Алексей: Я уже здесь.", {
      characters: [{ id: "sofia", name: "София" }],
      userInstruction: "В комнату входит Алексей, старый знакомый Софии."
    }),
    null
  );
});

test("Sofia may address Max directly; a narrator cannot record his response as fact",()=>{
  const direction="— Макс, подойди к окну. Говори тихо.";
  assert.deepEqual(validateDirectAddress(direction), []);
  assert.ok(validateDirectAddress(direction+"\nМакс ответил: «Хорошо».").length>0);
  assert.ok(validateDirectAddress(direction+"\nМакс обнял Софию.").length>0);
});
