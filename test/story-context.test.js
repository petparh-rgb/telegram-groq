import test from "node:test";
import assert from "node:assert/strict";
import {
  formatStoryTranscript,
  parsePlayerTurn,
  playerSpeechOnly,
  storyPlayerDialogueMessage,
  formatPlayerTurnForContext,
  buildSceneInstructionContext,
  buildAntiRepetitionContext,
  findRepetitions,
  isSilenceMetaComment,
  limitProviderMessages,
} from "../src/story-context.js";
import { buildConversationContinuityRules } from "../src/conversation-continuity.js";
import { buildCharacterInitiativeRules } from "../src/character-defaults.js";


test("both asterisk forms are private directions, in order with spoken dialogue", () => {
  const turn = "Привет. *София меняет тему.* **Артём открывает окно.** Как дела?";
  assert.deepEqual(parsePlayerTurn(turn), [
    { type: "speech", text: "Привет." },
    { type: "direction", text: "София меняет тему." },
    { type: "direction", text: "Артём открывает окно." },
    { type: "speech", text: "Как дела?" },
  ]);
  assert.equal(playerSpeechOnly(turn), "Привет.\nКак дела?");
  assert.deepEqual(storyPlayerDialogueMessage(turn), { role: "user", content: "Макс: Привет.\nКак дела?" });
});

test("direction-only turns are not shipped to a character as Max dialogue", () => {
  for (const turn of ["*Пусть София меняет тему.*", "**Пусть София меняет тему.**"]) {
    assert.equal(storyPlayerDialogueMessage(turn), null);
    assert.equal(formatPlayerTurnForContext(turn), "");
    const formatted = formatPlayerTurnForContext(turn, { includeDirections: true });
    assert.match(formatted, /СКРЫТАЯ РЕЖИССУРА — НЕ ПРОИЗНЕСЕНО/);
    assert.doesNotMatch(formatted, /РЕПЛИКА/);
    const context = buildSceneInstructionContext({ latestUserMessage: turn });
    assert.match(context, /Пусть София меняет тему/);
    assert.match(context, /Персонажи не слышат эти указания/);
    assert.match(context, /будущий шаг не записывай как факт/);
  }
});

test("directions do not become evidence or old dialogue after the turn", () => {
  const rows = [
    { role: "user", content: "Привет. *Смена темы через минуту.*" },
    { role: "user", content: "**Неизвестный персонаж собирается открыть дверь.**" },
    { role: "assistant", character_id: "s", content: "Я услышала стук." },
  ];
  const transcript = formatStoryTranscript(rows, [{id: "s", name: "София"}], "Макс");
  assert.match(transcript, /РЕПЛИКА\/ТЕКСТ МАКСА.*Привет/);
  assert.match(transcript, /Я услышала стук/);
  assert.doesNotMatch(transcript, /Смена темы|собирается открыть/);
  assert.doesNotMatch(buildAntiRepetitionContext(rows), /Смена темы|собирается открыть/);
});

test("unbalanced stars stay literal rather than hiding part of the player's words", () => {
  assert.equal(playerSpeechOnly("Что это **значит?*"), "Что это **значит?*");
  assert.equal(playerSpeechOnly("Текст с одиночным * знаком"), "Текст с одиночным * знаком");
});

test("keeps speaker identity by character ID even when ID types differ", () => {
  const transcript = formatStoryTranscript(
    [
      { role: "user", content: "Я здесь." },
      { role: "assistant", character_id: 12, content: "Я Алина." },
    ],
    [{ id: "12", name: "Алина" }],
    "Пользователь"
  );
  assert.match(transcript, /Пользователь \[ПОЛЬЗОВАТЕЛЬ\]:\n\[РЕПЛИКА\/ТЕКСТ МАКСА\]: Я здесь\./);
  assert.match(transcript, /Алина \[ID: 12\]: Я Алина\./);
});

test("does not silently attribute an unknown character message to another character", () => {
  const transcript = formatStoryTranscript(
    [{ role: "assistant", character_id: "missing-id", content: "Реплика." }],
    [{ id: "known-id", name: "Виктория" }]
  );
  assert.match(transcript, /НЕОПОЗНАННЫЙ УЧАСТНИК/);
  assert.match(transcript, /missing-id/);
  assert.doesNotMatch(transcript, /Виктория/);
});

test("keeps two characters with the same name distinguishable by ID", () => {
  const transcript = formatStoryTranscript(
    [
      { role: "assistant", character_id: "a", content: "Первая." },
      { role: "assistant", character_id: "b", content: "Вторая." },
    ],
    [{ id: "a", name: "Алина" }, { id: "b", name: "Алина" }]
  );
  assert.match(transcript, /Алина \[ID: a\]: Первая\./);
  assert.match(transcript, /Алина \[ID: b\]: Вторая\./);
});

test("detects repeated sentences inside one generated response", () => {
  const repeated = "Она медленно подошла к окну и посмотрела на улицу, пытаясь понять, что происходит. Она медленно подошла к окну и посмотрела на улицу, пытаясь понять, что происходит.";
  assert.ok(findRepetitions(repeated).length > 0);
});

test("detects a repeated sentence from the same character's recent reply", () => {
  const sentence = "Она медленно подошла к окну и посмотрела на улицу, пытаясь понять, что происходит.";
  assert.ok(findRepetitions("Она медленно подошла к окну и посмотрела на улицу, пытаясь понять, что происходит.", [sentence]).length > 0);
});


test("detects a sentence already used by another character", () => {
  const otherCharacterReply = "Она медленно подошла к окну и посмотрела на улицу, пытаясь понять, что происходит.";
  const currentCharacterReply = "Она медленно подошла к окну и посмотрела на улицу, пытаясь понять, что происходит.";
  assert.ok(findRepetitions(currentCharacterReply, [otherCharacterReply]).length > 0);
});

test("detects near-identical repeated sentences with small wording changes", () => {
  const previous = "Она медленно подошла к окну и посмотрела на улицу, пытаясь понять, что происходит.";
  const current = "Она неспешно подошла к окну и посмотрела на улицу, пытаясь понять, что происходит.";
  assert.ok(findRepetitions(current, [previous]).length > 0);
});

test("detects identical short replies that contain no long sentence", () => {
  const previous = "Я согласна. Давай начнём.";
  assert.ok(findRepetitions("Я согласна. Давай начнём.", [previous]).length > 0);
});

test("detects near-identical full replies across multiple sentences", () => {
  const previous = "Я подхожу к окну и смотрю на улицу. Мне хочется понять, что там происходит.";
  const current = "Я подхожу к окну, смотрю на улицу и хочу понять, что там происходит.";
  assert.ok(findRepetitions(current, [previous]).length > 0);
});

test("provides a speaker-labelled recent scene journal", () => {
  const journal = buildAntiRepetitionContext(
    [{ role: "assistant", character_id: "a", content: "Я уже закрыла дверь." }],
    [{ id: "a", name: "Алина" }],
    "a"
  );
  assert.match(journal, /Алина \[ID: a\]/);
  assert.match(journal, /ТВОЯ ПРЕДЫДУЩАЯ РЕПЛИКА/);
});


test("scene continuity context includes the full chronological transcript and character IDs", async () => {
  const { formatSceneContinuityContext } = await import("../src/story-context.js");
  const context = formatSceneContinuityContext({
    story: { title: "Встреча", scene: "Гостиная", summary: "Дмитрий покинул дом ранее." },
    characters: [{ id: "d1", name: "Дмитрий" }, { id: "s1", name: "София" }],
    previousState: "Дмитрий сидит на диване.",
    transcript: "Дмитрий [ID: d1]: Я встаю и выхожу из комнаты.\nСофия [ID: s1]: Я слышу закрывшуюся дверь.",
    latestEvent: "Персонаж: София [ID: s1]\nЯ слышу закрывшуюся дверь.",
  });
  assert.ok(context.includes("Дмитрий [ID: d1]"));
  assert.ok(context.includes("София [ID: s1]"));
  assert.ok(context.includes("Дмитрий сидит на диване"));
  assert.ok(context.includes("Дмитрий покинул дом ранее."));
  assert.match(context, /выхожу из комнаты/);
  assert.match(context, /ПОСЛЕДНЯЯ СОХРАНЁННАЯ РЕПЛИКА/);
});

test("scene continuity context marks the initial scene as historical, not current state", async () => {
  const { formatSceneContinuityContext } = await import("../src/story-context.js");
  const context = formatSceneContinuityContext({
    story: { title: "Дом", scene: "Кухня" },
    characters: [{ id: 5, name: "Алина" }],
    transcript: "Алина [ID: 5]: Я уже в саду.",
  });
  assert.match(context, /только исходная точка/i);
  assert.match(context, /Я уже в саду/);
});


test("recognizes meta-commentary that narrates a character's silence", () => {
  assert.equal(
    isSilenceMetaComment("Я не стану повторять уже высказанное. Пока внимательно слежу за происходящим и жду подходящего момента, чтобы внести свой вклад."),
    true
  );
  assert.equal(isSilenceMetaComment("Мне пока нечего добавить, поэтому я останусь в стороне."), true);
});

test("does not suppress an actual in-scene action involving waiting", () => {
  assert.equal(isSilenceMetaComment("Я жду у двери, пока Алина вернётся, и проверяю, закрыт ли замок."), false);
  assert.equal(isSilenceMetaComment("Я молча поднимаю со стола телефон и набираю номер."), false);
});


test("provider context keeps the latest user instruction when system prompt exceeds budget", async () => {
  const { limitProviderMessages } = await import("../src/story-context.js");
  const messages = [
    { role: "system", content: "SYSTEM-START " + "системные правила ".repeat(1800) + " SYSTEM-END" },
    { role: "user", content: "Старая реплика из истории. ".repeat(300) },
    { role: "assistant", content: "Предыдущий ответ персонажа. ".repeat(200) },
    { role: "user", content: "CURRENT-TURN-INSTRUCTION: ответь от лица Софии на последнее событие." },
  ];
  const limited = limitProviderMessages(messages, 18_000);
  assert.ok(limited.reduce((sum, item) => sum + item.content.length, 0) <= 18_000);
  assert.equal(limited[limited.length - 1].content, messages[3].content);
  assert.ok(limited.some((item) => item.content.includes("SYSTEM-START")));
  assert.ok(limited.some((item) => item.content.includes("Предыдущий ответ персонажа")));
});

test("provider context preserves the tail of an oversized latest instruction", async () => {
  const { limitProviderMessages } = await import("../src/story-context.js");
  const latest = "BEGIN " + "лишний текст ".repeat(1500) + "END-OF-TURN-INSTRUCTION";
  const limited = limitProviderMessages([
    { role: "system", content: "Правила персонажа ".repeat(1000) },
    { role: "user", content: latest },
  ], 5_000);
  assert.equal(limited[limited.length - 1].role, "user");
  assert.ok(limited[limited.length - 1].content.endsWith("END-OF-TURN-INSTRUCTION"));
});


test("scene instruction context preserves the user's premise and current turn as binding", async () => {
  const { buildSceneInstructionContext } = await import("../src/story-context.js");
  const context = buildSceneInstructionContext({
    scene: "София и Макс уже находятся в гостиничном номере. Артём остался внизу.",
    latestUserMessage: "Я говорю Софии, что мы уезжаем прямо сейчас."
  });
  assert.match(context, /София и Макс уже находятся в гостиничном номере/);
  assert.match(context, /Артём остался внизу/);
  assert.match(context, /мы уезжаем прямо сейчас/);
  assert.match(context, /Не переворачивай их смысл/);
  assert.match(context, /считай его уже совершённым/);
});

test("scene instruction context handles an unset premise without inventing one", async () => {
  const { buildSceneInstructionContext } = await import("../src/story-context.js");
  const context = buildSceneInstructionContext({});
  assert.match(context, /Пользователь не задавал отдельную вводную сцену/);
  assert.match(context, /Отдельное указание на текущий ход не передано/);
});


test("provider context keeps separately supplied user settings ahead of oversized general prompts", async () => {
  const { limitProviderMessages } = await import("../src/story-context.js");
  const messages = [
    { role: "system", content: "USER-SAVED-SETTINGS: relationship=custom; speech_style=direct; profanity=strong" },
    { role: "system", content: "GENERAL-PROMPT " + "общие инструкции ".repeat(1200) },
    { role: "user", content: "CURRENT-USER-TURN: сделай то, что я указал." },
  ];
  const limited = limitProviderMessages(messages, 5_000);
  assert.equal(limited[0].content, messages[0].content);
  assert.ok(limited.some((item) => item.content.includes("USER-SAVED-SETTINGS")));
  assert.ok(limited.some((item) => item.content.includes("CURRENT-USER-TURN")));
  assert.ok(limited.reduce((sum, item) => sum + item.content.length, 0) <= 5_000);
});


test("provider compaction preserves tagged scene memory and private character context", () => {
  const system = [
    "CORE RULES: do not invent Max's actions or consent.",
    "[[KEEP:SCENE_STATE]]SCENE_FACT_123[[/KEEP]]",
    "A long middle section that can be removed. ".repeat(120),
    "[[KEEP:PRIVATE_PHONE]]PRIVATE_CALL_FACT_456[[/KEEP]]",
    "TAIL RULE: answer only as the current character.",
  ].join("\n");
  const limited = limitProviderMessages([
    { role: "system", content: system },
    { role: "user", content: "CURRENT_USER_INSTRUCTION" },
  ], 2400, { systemBudgetChars: 1600 });
  const result = limited[0].content;
  assert.match(result, /CORE RULES/);
  assert.match(result, /SCENE_FACT_123/);
  assert.match(result, /PRIVATE_CALL_FACT_456/);
  assert.match(result, /TAIL RULE/);
  assert.doesNotMatch(result, /\[\[KEEP:/);
});

test("provider compaction keeps the newest user instruction alongside prioritized system facts", () => {
  const limited = limitProviderMessages([
    { role: "system", content: "Rules [[KEEP:SCENE_STATE]]SCENE_FACT[[/KEEP]] ".repeat(100) },
    { role: "user", content: "LATEST_USER_INSTRUCTION" },
  ], 1800, { systemBudgetChars: 1000 });
  assert.equal(limited.at(-1).role, "user");
  assert.match(limited.at(-1).content, /LATEST_USER_INSTRUCTION/);
  assert.match(limited[0].content, /SCENE_FACT/);
});


test("provider compaction preserves player agency and character-specific rules before lower-priority history", () => {
  const system = [
    "INTRODUCTION: current character.",
    "[[KEEP:SCENE_STATE]]SCENE_STATE_FACT[[/KEEP]]",
    "[[KEEP:PLAYER_AGENCY]]PLAYER_AGENCY_RULE: never invent Max's words, actions, thoughts, feelings or consent.[[/KEEP]]",
    "[[KEEP:RELATIONSHIP_RULES]]RELATIONSHIP_RULE: Sofia's private dynamic applies only to Sofia and Max.[[/KEEP]]",
    "[[KEEP:CORE_RULES]]CORE_RULE: keep each character's authorship separate.[[/KEEP]]",
    "[[KEEP:CHARACTER_IDENTITY]]CHARACTER_IDENTITY: preserve the character's own personality.[[/KEEP]]",
    "[[KEEP:PRIVATE_PHONE]]PRIVATE_CALL_FACT[[/KEEP]]",
    "[[KEEP:ARCHIVED_FACTS]]ARCHIVED_FACT[[/KEEP]]",
    "[[KEEP:ARCHIVED_EVIDENCE]]ARCHIVED_SOURCE_EVIDENCE[[/KEEP]]",
    "[[KEEP:WORLD_LIFE]]WORLD_FACT[[/KEEP]]",
    "[[KEEP:USER_PROFILE]]USER_PROFILE_FACT[[/KEEP]]",
    "[[KEEP:RELATIONSHIP_METRICS]]RELATIONSHIP_METRIC[[/KEEP]]",
    "[[KEEP:RELATIONSHIPS]]CHARACTER_RELATIONSHIP_FACT[[/KEEP]]",
    "[[KEEP:STORY_SUMMARY]]STORY_SUMMARY_FACT[[/KEEP]]",
    "LOW_PRIORITY_FILLER ".repeat(1200),
    "TAIL: keep the current turn open for the user.",
  ].join("\n");
  const limited = limitProviderMessages([
    { role: "system", content: system },
    { role: "user", content: "LATEST_USER_INSTRUCTION" },
  ], 12_500, { systemBudgetChars: 8_000 });
  const result = limited[0].content;
  for (const token of [
    "PLAYER_AGENCY_RULE",
    "RELATIONSHIP_RULE",
    "CORE_RULE",
    "CHARACTER_IDENTITY",
    "SCENE_STATE_FACT",
    "PRIVATE_CALL_FACT",
    "ARCHIVED_FACT",
    "ARCHIVED_SOURCE_EVIDENCE",
    "LATEST_USER_INSTRUCTION",
  ]) {
    assert.ok(limited.some((item) => item.content.includes(token)), `missing ${token}`);
  }
  assert.doesNotMatch(result, /\[\[KEEP:/);
  assert.ok(limited.reduce((sum, item) => sum + item.content.length, 0) <= 12_500);
});


test("provider compaction preserves the actual Max-agency rules from production prompt blocks", () => {
  const criticalPlayerRule = "КРИТИЧЕСКОЕ ПРАВИЛО ДЛЯ МАКСА: никогда не придумывай за него слова, действия, решения, мысли, чувства, согласие, отказ или физические реакции.";
  const coreRules = [buildConversationContinuityRules(), buildCharacterInitiativeRules()].join("\n");
  const system = [
    "INTRODUCTION: current character.",
    "[[KEEP:PLAYER_AGENCY]]" + criticalPlayerRule + "\nСТРОГОЕ РАЗДЕЛЕНИЕ ПЕРСОНАЖЕЙ: отдельное авторство каждого участника.[[/KEEP]]",
    "[[KEEP:CORE_RULES]]" + coreRules + "[[/KEEP]]",
    "[[KEEP:STORY_SUMMARY]]" + "OLD_HISTORY ".repeat(300) + "[[/KEEP]]",
    "LOW_PRIORITY_FILLER ".repeat(1200),
  ].join("\n");
  const limited = limitProviderMessages([
    { role: "system", content: system },
    { role: "user", content: "LATEST_USER_INSTRUCTION" },
  ], 12_500, { systemBudgetChars: 8_000 });
  const result = limited[0].content;
  assert.ok(result.includes(criticalPlayerRule));
  assert.ok(result.includes("Не продолжай за него сцену и не приписывай ему мысли, чувства, реплики, решения, согласие, отказ или физические реакции."));
  assert.ok(limited.some((item) => item.content.includes("LATEST_USER_INSTRUCTION")));
});

test("provider compaction retains both sides of the latest follow-up", () => {
  const messages = [
    { role: "system", content: "Background ".repeat(1200) +
      "[[KEEP:RECENT_DIALOGUE]]София сказала, что встреча в пятницу. Макс уточнил: «В котором часу?»[[/KEEP]]" +
      "[[KEEP:SCENE_STATE]]Место встречи — кафе.[[/KEEP]]" },
    { role: "user", content: "В котором часу?" },
  ];
  const [system, user] = limitProviderMessages(messages, 1800);
  assert.match(system.content, /София сказала, что встреча в пятницу/);
  assert.match(system.content, /В котором часу/);
  assert.match(system.content, /Место встречи — кафе/);
  assert.equal(user.content, "В котором часу?");
});

test("tight request compaction preserves a direct archived source before general memory hints", () => {
  const block = (name, value) => "[[KEEP:" + name + "]]" + value + "[[/KEEP]]";
  const [system, user] = limitProviderMessages([
    {role:"system",content:[
      block("CORE_RULES", "Говори от себя."),
      block("LONG_TERM_MEMORY", "L".repeat(1500)),
      block("ARCHIVED_FACTS", "F".repeat(1500)),
      block("ARCHIVED_EVIDENCE", "Я вернула книгу у фонтана."),
    ].join("\n")},
    {role:"user",content:"Что было в прошлой истории?"},
  ], 1200);
  assert.match(system.content,/вернула книгу у фонтана/);
  assert.match(system.content,/Говори от себя/);
  assert.match(user.content,/прошлой истории/);
});


test("actual scene provider history no longer prefixes hidden text with Max's name", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const bot = await readFile(new URL("../src/bot.js", import.meta.url), "utf8");
  const from = bot.indexOf("const messages = history.map((m) => {");
  const to = bot.indexOf("const phaseInstruction", from);
  assert.ok(from > 0 && to > from);
  const history = [
    {role:"user", content:"*Сменить тему, персонажи об этом не знают.*"},
    {role:"assistant", character_id:"s", content:"Сегодня шёл снег."},
    {role:"user", content:"Привет! **София меняет тему.**"},
  ];
  const rows = runInNewContext(bot.slice(from,to)+"messages",{
    history, story:{characters:[{id:"s",name:"София"}]}, character:{id:"s"},
    playerName:"Макс",storyPlayerDialogueMessage,
  });
  assert.equal(JSON.stringify(rows),JSON.stringify([
    {role:"assistant",content:"Сегодня шёл снег."},{role:"user",content:"Макс: Привет!"},
  ]));
});

test("scene snapshot retains a pure director note separately and in chronological order", async()=>{
  const {formatStoryTranscript}=await import("../src/story-context.js");
  const history=[
    {role:"user",content:"*Чашка разбилась.*"},
    {role:"assistant",character_id:"s",content:"Принесу веник."},
    {role:"user",content:"Дальше"},
  ];
  const roster=[{id:"s",name:"София"}];
  const snapshot=formatStoryTranscript(history,roster,"Макс",{includeDirections:true});
  assert.match(snapshot,/СКРЫТАЯ РЕЖИССУРА, НЕ РЕПЛИКА\]: Чашка разбилась\./);
  assert.ok(snapshot.indexOf("Чашка разбилась")<snapshot.indexOf("Принесу веник"));
  assert.doesNotMatch(formatStoryTranscript(history,roster,"Макс"),/Чашка/);
});

test("a later continue retains earlier directions without duplicating the current turn", async()=>{
  const {recentAuthorDirections}=await import("../src/story-context.js");
  const history=[
    {role:"user",content:"*Дверь закрылась.* Пойдём?"},
    {role:"assistant",content:"Да."},
    {role:"user",content:"*Окно открылось.*"},
    {role:"user",content:"Дальше"},
  ];
  const plan=recentAuthorDirections(history);
  assert.match(plan,/Дверь закрылась/);
  assert.match(plan,/Окно открылось/);
  assert.doesNotMatch(plan,/Пойдём|Дальше/);
  assert.doesNotMatch(recentAuthorDirections(history.slice(0,-1)),/Окно/);
});
