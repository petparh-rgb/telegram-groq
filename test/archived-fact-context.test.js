import test from "node:test";
import assert from "node:assert/strict";
import { createArchivedFactContextLoader } from "../src/archived-fact-context.js";

const facts = [
  {
    id: "f1",
    fact: "София обещала приехать в субботу.",
    source_message_ids: ["m1", "m2"],
    known_by: ["sofia"],
    importance: 5,
    occurred_at: "2026-12-01T10:00:00Z",
  },
  {
    id: "f2",
    fact: "Анна тайно встретилась с Дмитрием.",
    source_message_ids: ["m3"],
    known_by: ["anna"],
    importance: 5,
    occurred_at: "2026-12-02T10:00:00Z",
  },
];

test("archived context returns only facts known by the requested character", async () => {
  const calls = [];
  const load = createArchivedFactContextLoader({
    db: async (table, params) => {
      calls.push({ table, params });
      if (table === "story_fact_archive") return [{ ...facts[0], source_message_ids: ["m1", "m2", "m3"] }, facts[1]];
      if (table === "messages") return [
        { id: "m1", role: "user", content: "Ты приедешь в субботу?", created_at: "2026-12-01T10:00:00Z" },
        { id: "m2", role: "assistant", character_id: "sofia", content: "Да, обещаю.", created_at: "2026-12-01T10:00:01Z" },
        { id: "m3", role: "assistant", character_id: "anna", content: "Чужая личная реплика.", created_at: "2026-12-01T10:00:02Z" },
      ];
      return [];
    },
    formatStoryTranscript: (messages, roster, player) => messages.map((m) =>
      m.role === "user" ? `${player}: ${m.content}` : `${roster.find((c) => c.id === m.character_id)?.name}: ${m.content}`
    ).join("\n"),
    rankRelevantArchivedFacts: (rows, characterId, query, limit) => rows
      .filter((row) => row.known_by.includes(characterId))
      .filter((row) => !query || row.fact.includes("субботу"))
      .slice(0, limit),
  });

  const result = await load("story-1", "sofia", "субботу", {
    characters: [{ id: "sofia", name: "София" }],
    characterName: "София",
    limit: 8,
    sourceLimit: 12,
  });

  assert.match(result.context, /София обещала приехать/);
  assert.doesNotMatch(result.context, /Анна тайно/);
  assert.doesNotMatch(result.directEvidence, /Ты приедешь/);
  assert.match(result.directEvidence, /София: Да, обещаю/);
  assert.doesNotMatch(result.directEvidence, /Чужая личная реплика/);
  assert.equal(calls[0].table, "story_fact_archive");
  assert.equal(calls[0].params.story_id, "eq.story-1");
  assert.equal(calls[1].table, "messages");
  assert.equal(Object.hasOwn(calls[1].params, "story_id"), false, "source evidence must be loadable from previous stories");
});

test("a known fact never exposes unrelated private details from the same user message", async () => {
  const load = createArchivedFactContextLoader({
    db: async (table) => {
      if (table === "story_fact_archive") return [{
        id: "known-fact",
        story_id: "current-story",
        fact: "София пообещала приехать в субботу.",
        source_message_ids: ["mixed-user-message", "sofia-reply"],
        known_by: ["sofia"],
        importance: 5,
      }];
      if (table === "messages") return [
        {
          id: "mixed-user-message",
          role: "user",
          content: "*София обещает приехать в субботу* *Анна тайно встречается с Дмитрием*",
        },
        {
          id: "sofia-reply",
          role: "assistant",
          character_id: "sofia",
          content: "Я обещала приехать в субботу.",
        },
      ];
      return [];
    },
    formatStoryTranscript: (messages) => messages.map((message) => message.content).join("\n"),
    rankRelevantArchivedFacts: (rows, characterId) => rows.filter((row) => row.known_by.includes(characterId)),
  });
  const result = await load("current-story", "sofia", "", {
    characters: [{ id: "sofia", name: "София" }],
    characterName: "София",
  });
  assert.match(result.context, /София пообещала приехать/);
  assert.doesNotMatch(result.directEvidence, /Анна тайно встречается/);
  assert.doesNotMatch(result.directEvidence, /София обещает приехать/);
  assert.match(result.directEvidence, /Я обещала приехать/);
});

test("cross-story archive lookup is scoped to the authorized chat and character knowledge", async () => {
  let archiveParams;
  const load = createArchivedFactContextLoader({
    db: async (table, params) => {
      if (table === "story_fact_archive") {
        archiveParams = params;
        return [facts[0]];
      }
      if (table === "messages") return [
        { id: "m2", role: "assistant", character_id: "sofia", content: "Да, обещаю." },
      ];
      return [];
    },
    formatStoryTranscript: (messages) => messages.map((m) => m.content).join("\n"),
    rankRelevantArchivedFacts: (rows, characterId, _query, limit) => rows
      .filter((row) => row.known_by.includes(characterId))
      .slice(0, limit),
  });

  const result = await load(null, "sofia", "", {
    chatId: "965384840",
    characterName: "София",
  });
  assert.equal(archiveParams.chat_id, "eq.965384840");
  assert.match(result.context, /София обещала/);
  assert.match(result.directEvidence, /Да, обещаю/);
});

test("missing story and chat scope returns empty context without querying storage", async () => {
  let queried = false;
  const load = createArchivedFactContextLoader({
    db: async () => { queried = true; return []; },
    formatStoryTranscript: () => "",
    rankRelevantArchivedFacts: () => [],
  });
  assert.deepEqual(await load(null, "sofia"), { context: "", directEvidence: "" });
  assert.equal(queried, false);
});

test("archive facts without a known_by grant never produce context or source lookups", async () => {
  let messagesQueried = false;
  const load = createArchivedFactContextLoader({
    db: async (table) => {
      if (table === "story_fact_archive") return [{ ...facts[0], known_by: ["anna"] }];
      if (table === "messages") messagesQueried = true;
      return [];
    },
    formatStoryTranscript: () => "",
    rankRelevantArchivedFacts: (rows, characterId) => rows.filter((row) => row.known_by.includes(characterId)),
  });
  assert.deepEqual(await load("story-1", "sofia"), { context: "", directEvidence: "" });
  assert.equal(messagesQueried, false);
});


test("active story lookup merges prior plots from the same chat and loads old source messages", async () => {
  const calls = [];
  const load = createArchivedFactContextLoader({
    db: async (table, params) => {
      calls.push({ table, params });
      if (table === "story_fact_archive" && params.chat_id) {
        return [{ ...facts[0], id: "old-fact", story_id: "old-story", source_message_ids: ["old-message"] }];
      }
      if (table === "story_fact_archive" && params.story_id) {
        return [{ ...facts[0], id: "current-fact", story_id: "current-story", source_message_ids: ["current-message"] }];
      }
      if (table === "messages") return [
        { id: "old-message", story_id: "old-story", role: "assistant", character_id: "sofia", content: "В старой истории я обещала приехать.", created_at: "2026-11-01T10:00:00Z" },
        { id: "current-message", story_id: "current-story", role: "assistant", character_id: "sofia", content: "Я помню обещание.", created_at: "2026-12-01T10:00:00Z" },
      ];
      if (table === "stories") return [
        { id: "old-story", title: "Старая история" },
        { id: "current-story", title: "Новая история" },
      ];
      return [];
    },
    formatStoryTranscript: (messages) => messages.map((message) => message.content).join("\n"),
    rankRelevantArchivedFacts: (rows, characterId, _query, limit) => rows
      .filter((row) => row.known_by.includes(characterId))
      .slice(0, limit),
  });
  const result = await load("current-story", "sofia", "", {
    chatId: "965384840",
    characters: [{ id: "sofia", name: "София" }],
    characterName: "София",
    limit: 10,
    sourceLimit: 20,
  });
  assert.match(result.context, /Старая история/);
  assert.match(result.context, /Новая история/);
  assert.match(result.directEvidence, /В старой истории/);
  assert.match(result.directEvidence, /Я помню обещание/);
  assert.ok(calls.some((call) => call.table === "messages"
    && !Object.hasOwn(call.params, "story_id")));
});


test("legacy known_by grants cannot expose a fact without the character's own source reply", async () => {
  let messagesQueried = false;
  const load = createArchivedFactContextLoader({
    db: async (table) => {
      if (table === "story_fact_archive") return [{
        id: "legacy-leak",
        story_id: "old-story",
        fact: "Анна тайно встретилась с Дмитрием.",
        source_message_ids: ["anna-source"],
        known_by: ["sofia", "anna"],
        participant_ids: ["anna"],
        importance: 5,
      }];
      if (table === "messages") {
        messagesQueried = true;
        return [{
          id: "anna-source",
          role: "assistant",
          character_id: "anna",
          content: "Я тайно встретилась с Дмитрием.",
        }];
      }
      return [];
    },
    formatStoryTranscript: (messages) => messages.map((message) => message.content).join("\\n"),
    rankRelevantArchivedFacts: (rows, characterId) => rows.filter((row) => row.known_by.includes(characterId)),
  });

  const result = await load("current-story", "sofia");
  assert.equal(messagesQueried, true);
  assert.deepEqual(result, { context: "", directEvidence: "" });
});

test("Sofia recalls an archived personal lesson even when the current question uses other words", async () => {
  const fact = "Я поняла, что мне важнее всего доверие.";
  const load = createArchivedFactContextLoader({
    db: async table => {
      if (table === "story_fact_archive") return [{
        id: "lesson", story_id: "story-1", fact, fact_key: "sofia lesson 2",
        source_message_ids: ["2"], known_by: ["s"],
      }];
      if (table === "messages") return [{ id: "2", role: "assistant", character_id: "s", content: fact }];
      return [];
    },
    formatStoryTranscript: messages => messages.map(message => message.content).join("\n"),
    rankRelevantArchivedFacts: () => [],
  });
  const result = await load("story-1", "s", "Как прошёл день?", { characterName: "София" });
  assert.match(result.context, /Личный вывод Софии.*важнее всего доверие/);
  const other = await load("story-1", "a", "Как прошёл день?", { characterName: "Анна" });
  assert.equal(other.context, "");
});
