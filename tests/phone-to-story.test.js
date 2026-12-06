import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPhoneStoryContinuationPrompt,
  getPhoneStoryInviteCandidates,
  buildPhoneStoryExtractionMessages,
  buildPhoneStoryOpeningPrompt,
  buildPhoneStoryTransferContext,
  formatPhoneTranscriptForStory,
  loadActiveStoryForChat,
  parsePhoneStoryExtraction,
} from "../src/phone-to-story.js";

test("phone invite picker includes existing story members but excludes the caller and minors", () => {
  const candidates = getPhoneStoryInviteCandidates([
    { id: "sofia", name: "София", adult: true },
    { id: "artem", name: "Артём", adult: true },
    { id: "darya", name: "Дарья", adult: true },
    { id: "minor", name: "Несовершеннолетний", adult: false },
    { id: "bad", name: "" , adult: true },
  ], "sofia", (character) => character.adult);
  assert.deepEqual(candidates.map((character) => character.id), ["artem", "darya"]);
});

test("phone story extraction preserves the supplied recent three pairs and speaker roles", () => {
  const messages = buildPhoneStoryExtractionMessages({
    characterName: "София",
    characterId: "sofia-id",
    continuitySummary: "Ранее обсудили кафе.",
    characterMentionContext: "Артём [ID: artem-id] упомянут в звонке.",
    additionalCharacters: [{ id: "artem-id", name: "Артём" }],
    transcript: [
      { speaker_type: "user", content: "Соф, пойдём в кафе." },
      { speaker_type: "character", content: "Давай." },
      { speaker_type: "user", content: "Возьмём детское пиво." },
      { speaker_type: "character", content: "О да, хочу." },
    ],
  });
  assert.equal(messages.length, 2);
  assert.match(messages[0].content, /ясное согласие/);
  assert.match(messages[1].content, /СОБЕСЕДНИК: София \[ID: sofia-id\]/);
  assert.match(messages[1].content, /Артём \[ID: artem-id\]/);
  assert.match(messages[1].content, /СВОДКА РАННИХ РЕПЛИК/);
  const dialogue = JSON.parse(messages[1].content.split("ПОСЛЕДНИЕ ТРИ ПАРЫ РЕПЛИК ПО ПОРЯДКУ (не более шести сообщений):\n")[1]);
  assert.deepEqual(dialogue.map((item) => item.speaker), ["Макс", "София", "Макс", "София"]);
  assert.equal(dialogue.length, 4);
});

test("phone story extraction preserves at most three paired exchanges supplied by the transfer selector", () => {
  const transcript = Array.from({ length: 6 }, (_, index) => ({
    speaker_type: index % 2 === 0 ? "user" : "character",
    content: "message-" + (index + 1),
  }));
  const messages = buildPhoneStoryExtractionMessages({
    characterName: "София",
    transcript,
  });
  const serialized = messages[1].content;
  assert.match(serialized, /message-1/);
  assert.match(serialized, /message-6/);
  assert.equal((serialized.match(/"text":/g) || []).length, 6);
});

test("phone story transfer combines the complete saved summary with all unsummarized turns", () => {
  const transcript = Array.from({ length: 18 }, (_, index) => ({
    speaker_type: index % 2 === 0 ? "user" : "character",
    content: "message-" + (index + 1),
  }));
  const result = buildPhoneStoryTransferContext({
    transcript,
    continuitySummary: "Ранее Макс и София обсуждали встречу в кафе.",
    continuityPendingMessages: 6,
  });
  assert.equal(result.ok, true);
  assert.equal(result.continuitySummary, "Ранее Макс и София обсуждали встречу в кафе.");
  assert.deepEqual(result.transcript.map((item) => item.content), [
    "message-13", "message-14", "message-15", "message-16", "message-17", "message-18",
  ]);
});

test("phone story transfer keeps all three pairs for a short call without a summary", () => {
  const transcript = Array.from({ length: 6 }, (_, index) => ({
    speaker_type: index % 2 === 0 ? "user" : "character",
    content: "message-" + (index + 1),
  }));
  const result = buildPhoneStoryTransferContext({ transcript });
  assert.equal(result.ok, true);
  assert.deepEqual(result.transcript, transcript);
});

test("phone story transfer fails closed when more than three pairs have no summary", () => {
  const transcript = Array.from({ length: 7 }, (_, index) => ({
    speaker_type: index % 2 === 0 ? "user" : "character",
    content: "message-" + (index + 1),
  }));
  const result = buildPhoneStoryTransferContext({ transcript });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "continuity_summary_missing");
});

test("phone story transfer waits when more than three pairs are not yet summarized", () => {
  const transcript = Array.from({ length: 12 }, (_, index) => ({
    speaker_type: index % 2 === 0 ? "user" : "character",
    content: "message-" + (index + 1),
  }));
  const result = buildPhoneStoryTransferContext({
    transcript,
    continuitySummary: "Ранее обсуждали кафе.",
    continuityPendingMessages: 7,
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "continuity_summary_pending");
});

test("phone story transfer rejects a pending count that cannot be found in the transcript", () => {
  const result = buildPhoneStoryTransferContext({
    transcript: [{ speaker_type: "user", content: "Последняя реплика" }],
    continuitySummary: "Ранее обсуждали кафе.",
    continuityPendingMessages: 2,
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "pending_messages_missing");
});

test("phone story extraction parser keeps only validated fields and clears unaccepted plans", () => {
  const parsed = parsePhoneStoryExtraction(JSON.stringify({
    title: "Кафе",
    accepted_plan: false,
    place: "Кафе",
    purpose: "Пиво",
    timing: "вечером",
    public_setup: "Разговор закончился на теме совместного отдыха.",
    opening_moment: "После завершения звонка.",
  }));
  assert.equal(parsed.accepted_plan, false);
  assert.equal(parsed.place, "");
  assert.equal(parsed.purpose, "");
  assert.equal(parsed.timing, "");
});

test("phone story extraction rejects malformed or incomplete output", () => {
  assert.throws(() => parsePhoneStoryExtraction("not json"));
  assert.throws(() => parsePhoneStoryExtraction(JSON.stringify({ title: "x" })));
});

test("opening prompt tells invited characters only the shared invitation details", () => {
  const prompt = buildPhoneStoryOpeningPrompt({
    callerName: "София",
    extraction: {
      accepted_plan: true,
      public_setup: "Макс и София договорились встретиться в кафе и выпить детского пива.",
      place: "кафе",
      purpose: "выпить детского пива",
      timing: "",
      opening_moment: "Они уже встретились за столиком.",
    },
    additionalCharacters: [{ id: "artem-id", name: "Артём" }],
  });
  assert.match(prompt, /София/);
  assert.match(prompt, /Артём \[ID: artem-id\]/);
  assert.match(prompt, /не слышали звонок/);
  assert.match(prompt, /Не пиши за него/);
});

test("transcript formatter ignores empty messages and bounds message size", () => {
  const result = formatPhoneTranscriptForStory([
    { speaker_type: "user", content: "" },
    { speaker_type: "character", content: "x".repeat(2000) },
  ], "София");
  assert.equal(result.length, 1);
  assert.equal(result[0].speaker, "София");
  assert.equal(result[0].text.length, 1800);
});

test("continuation prompt prioritizes the confirmed post-call opening moment without replaying the old scene", () => {
  const prompt = buildPhoneStoryContinuationPrompt({
    callerName: "София",
    extraction: {
      accepted_plan: true,
      public_setup: "Макс и София договорились о встрече.",
      place: "входная дверь",
      purpose: "ожидание Артёма",
      timing: "скоро",
      opening_moment: "Макс ждёт Артёма у входной двери в розовой юбке.",
    },
    additionalCharacters: [{ id: "artem-id", name: "Артём" }],
  });
  assert.match(prompt, /уже идущую историю/i);
  assert.match(prompt, /не начинай уже идущую сцену заново/);
  assert.match(prompt, /ОБЯЗАТЕЛЬНАЯ ТЕКУЩАЯ ТОЧКА СЦЕНЫ ПОСЛЕ ЗВОНКА/);
  assert.match(prompt, /Макс ждёт Артёма у входной двери в розовой юбке/);
  assert.match(prompt, /имеет приоритет над прежними позами/);
  assert.match(prompt, /не вводи всех участников истории автоматически/i);
  assert.match(prompt, /Артём \[ID: artem-id\]/);
  assert.match(prompt, /не слышали звонок/);
});

test("active story lookup loads the persisted story and refreshes the cache", async () => {
  const cached = new Map();
  const expected = { id: "story-1", characters: [] };
  let loadedId = null;
  const result = await loadActiveStoryForChat("chat-1", {
    getStoredActiveStoryState: async (chatId) => {
      assert.equal(chatId, "chat-1");
      return { active_story_id: "story-1" };
    },
    loadStoryForChat: async (chatId, storyId) => {
      assert.equal(chatId, "chat-1");
      loadedId = storyId;
      return expected;
    },
    activeStories: cached,
  });
  assert.equal(loadedId, "story-1");
  assert.equal(result, expected);
  assert.equal(cached.get("chat-1"), expected);
});

test("active story lookup returns the scoped cache only when no persisted state row exists", async () => {
  const cachedStory = { id: "cached-story" };
  const cached = new Map([["chat-1", cachedStory]]);
  const result = await loadActiveStoryForChat("chat-1", {
    getStoredActiveStoryState: async () => null,
    loadStoryForChat: async () => {
      throw new Error("must not load without a persisted active state");
    },
    activeStories: cached,
  });
  assert.equal(result, cachedStory);
});

test("active story lookup respects an explicitly cleared active story", async () => {
  const cached = new Map([["chat-1", { id: "stale-story" }]]);
  const result = await loadActiveStoryForChat("chat-1", {
    getStoredActiveStoryState: async () => ({ active_story_id: null }),
    loadStoryForChat: async () => {
      throw new Error("must not load a cleared story");
    },
    activeStories: cached,
  });
  assert.equal(result, null);
});

test("handoff preserves recent complete exchanges even with only one unsummarized message", () => {
  const transcript = Array.from({length: 12}, (_, i) => ({speaker_type: i % 2 ? "character" : "user", content: "m" + i}));
  const result = buildPhoneStoryTransferContext({transcript, continuitySummary:"Previous exchange", continuityPendingMessages:1});
  assert.equal(result.ok,true);
  assert.deepEqual(result.transcript, transcript.slice(-6));
});
