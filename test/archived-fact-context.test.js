import test from "node:test";
import assert from "node:assert/strict";
import { createArchivedFactContextLoader } from "../src/archived-fact-context.js";

const facts = [
  {
    id: "f1",
    story_id: "story-1",
    fact: "София обещала приехать в субботу.",
    source_message_ids: ["m1", "m2"],
    known_by: ["sofia"],
    importance: 5,
    occurred_at: "2026-12-01T10:00:00Z",
  },
  {
    id: "f2",
    story_id: "story-1",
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
        { id: "m2", story_id: "story-1", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "sofia", content: "Да, обещаю.", created_at: "2026-12-01T10:00:01Z" },
        { id: "m3", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "anna", content: "Чужая личная реплика.", created_at: "2026-12-01T10:00:02Z" },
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
          story_id: "current-story",
          role: "assistant", delivered_at:"2026-01-05T12:00:00Z",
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
        return [{ ...facts[0], chat_id: "965384840" }];
      }
      if (table === "messages") return [
        { id: "m2", story_id: "story-1", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "sofia", content: "Да, обещаю." },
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
      if (table === "story_fact_archive" && params.chat_id && !params.story_id) {
        return [
          { ...facts[0], chat_id: "965384840", id: "old-fact", story_id: "old-story", source_message_ids: ["old-message"] },
          { ...facts[0], chat_id: "965384840", id: "current-fact", story_id: "current-story", source_message_ids: ["current-message"] },
        ];
      }
      if (table === "messages") return [
        { id: "old-message", story_id: "old-story", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "sofia", content: "В старой истории я обещала приехать.", created_at: "2026-11-01T10:00:00Z" },
        { id: "current-message", story_id: "current-story", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "sofia", content: "Я помню обещание.", created_at: "2026-12-01T10:00:00Z" },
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
  assert.equal(calls.filter(call => call.table === "story_fact_archive").length, 1);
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
        chat_id: "test-chat",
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
          role: "assistant", delivered_at:"2026-01-05T12:00:00Z",
          character_id: "anna",
          content: "Я тайно встретилась с Дмитрием.",
        }];
      }
      return [];
    },
    formatStoryTranscript: (messages) => messages.map((message) => message.content).join("\\n"),
    rankRelevantArchivedFacts: (rows, characterId) => rows.filter((row) => row.known_by.includes(characterId)),
  });

  const result = await load("current-story", "sofia", "", { chatId: "test-chat" });
  assert.equal(messagesQueried, true);
  assert.deepEqual(result, { context: "", directEvidence: "" });
});

test("a cross-story source cannot prove a fact or leak its text", async () => {
  const calls = [];
  const load = createArchivedFactContextLoader({
    db: async (table, params) => {
      calls.push({ table, params });
      if (table === "story_fact_archive") return [
        { id: "bad", chat_id: "world", story_id: "s1", fact: "Unproven fact", known_by: ["c"], source_message_ids: ["wrong"] },
        { id: "good", chat_id: "world", story_id: "s1", fact: "Proven fact", known_by: ["c"], source_message_ids: ["right"] },
      ];
      if (table === "messages") return [
        { id: "wrong", story_id: "s2", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "c", content: "Wrong-story secret" },
        { id: "right", story_id: "s1", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "c", content: "Right evidence" },
      ];
      return [];
    },
    formatStoryTranscript: messages => messages.map(message => message.content).join("\n"),
    rankRelevantArchivedFacts: rows => rows,
  });
  const result = await load("s1", "c", "", { chatId: "world" });
  assert.match(result.context, /Proven fact/);
  assert.doesNotMatch(result.context, /Unproven fact/);
  assert.equal(result.directEvidence, "Right evidence");
  assert.ok(calls.some(({table, params}) => table === "story_fact_archive" && !params.story_id && params.chat_id === "eq.world"));
});

test("source budget is allocated to proven facts rather than irrelevant early IDs", async () => {
  const load = createArchivedFactContextLoader({
    db: async table => {
      if (table === "story_fact_archive") return [
        { id: "bad", story_id: "s", fact: "Unknown", known_by: ["c"], source_message_ids: ["foreign", "user"] },
        { id: "good", story_id: "s", fact: "Known", known_by: ["c"], source_message_ids: ["own"] },
      ];
      if (table === "messages") return [
        { id: "foreign", story_id: "s", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "other", content: "Other secret" },
        { id: "user", story_id: "s", role: "user", content: "User secret" },
        { id: "own", story_id: "s", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "c", content: "Own evidence" },
      ];
      return [];
    },
    formatStoryTranscript: messages => messages.map(message => message.content).join("\n"),
    rankRelevantArchivedFacts: rows => rows,
  });
  const result = await load("s", "c", "", { sourceLimit: 1 });
  assert.match(result.context, /Known/);
  assert.doesNotMatch(result.context, /Unknown/);
  assert.equal(result.directEvidence, "Own evidence");
});

test("story-only recall discards archive records from unrelated stories", async () => {
  const load = createArchivedFactContextLoader({
    db: async table => {
      assert.equal(table, "story_fact_archive");
      return [{ id: "bad", story_id: "other", fact: "Secret", known_by: ["c"], source_message_ids: ["m"] }];
    },
    formatStoryTranscript: () => "unexpected",
    rankRelevantArchivedFacts: rows => rows,
  });
  assert.deepEqual(await load("s", "c"), { context: "", directEvidence: "" });
});

test("Sofia recalls an archived personal lesson even when the current question uses other words", async () => {
  const fact = "Я поняла, что мне важнее всего доверие.";
  const load = createArchivedFactContextLoader({
    db: async table => {
      if (table === "story_fact_archive") return [{
        id: "lesson", story_id: "story-1", fact, fact_key: "sofia lesson 2",
        source_message_ids: ["2"], known_by: ["s"],
      }];
      if (table === "messages") return [{ id: "2", story_id: "story-1", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "s", content: fact }];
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


test("canonical shared chat scope rejects foreign and missing archive ownership before deduplication", async () => {
  const calls = [];
  const load = createArchivedFactContextLoader({
    normalizeChatId: id => id === "second-account" ? "shared" : id,
    db: async (table, params) => {
      calls.push({ table, params });
      if (table === "story_fact_archive") return [
        { id: "duplicate", chat_id: "foreign", story_id: "s", fact: "PRIVATE", known_by: ["c"], source_message_ids: ["foreign"] },
        { id: "missing", story_id: "s", fact: "UNKNOWN_SCOPE", known_by: ["c"], source_message_ids: ["missing"] },
        { id: "duplicate", chat_id: "shared", story_id: "s", fact: "Confirmed fact", known_by: ["c"], source_message_ids: ["own"] },
      ];
      if (table === "messages") {
        assert.equal(params.id, "in.(own)");
        return [{ id: "own", story_id: "s", role: "assistant", delivered_at:"2026-01-05T12:00:00Z", character_id: "c", content: "Own evidence" }];
      }
      return [];
    },
    formatStoryTranscript: messages => messages.map(message => message.content).join("\\n"),
    rankRelevantArchivedFacts: rows => rows,
  });
  const result = await load("s", "c", "", { chatId: "second-account" });
  assert.equal(calls.filter(call => call.table === "story_fact_archive").length, 1);
  assert.equal(calls[0].params.chat_id, "eq.shared");
  assert.match(result.context, /Confirmed fact/);
  assert.doesNotMatch(result.context, /PRIVATE|UNKNOWN_SCOPE/);
  assert.equal(result.directEvidence, "Own evidence");
});

test("archive source batches overlap with bounded concurrency and preserve evidence restrictions",async()=>{
 const ids=Array.from({length:200},(_,i)=>"m"+i);
 const records=Array.from({length:5},(_,i)=>({
   id:"f"+i,story_id:"s",fact:"Fact "+i,known_by:["c"],
   source_message_ids:ids.slice(i*40,(i+1)*40)
 }));
 let active=0,peak=0,calls=0;
 const load=createArchivedFactContextLoader({
  db:async(table,params)=>{
   if(table==="story_fact_archive")return records;
   if(table==="messages"){
    active++;peak=Math.max(peak,active);calls++;
    const requested=params.id.slice(4,-1).split(",");
    try{
     await new Promise(resolve=>setImmediate(resolve));
     return [...requested.map(id=>({id,story_id:"s",role:"assistant", delivered_at:"2026-01-05T12:00:00Z",character_id:"c",content:"Evidence "+id})),
       {id:"unexpected",story_id:"s",role:"assistant", delivered_at:"2026-01-05T12:00:00Z",character_id:"c",content:"UNREQUESTED"}];
    }finally{active--;}
   }
   return [];
  },
  formatStoryTranscript:rows=>rows.map(r=>r.content).join("\n"),
  rankRelevantArchivedFacts:rows=>rows
 });
 const result=await load("s","c","",{sourceLimit:5});
 assert.equal(calls,4);assert.equal(peak,3);
 assert.equal(result.context.split("\n").length,5);
 assert.equal(result.directEvidence.split("\n").length,5);
 assert.doesNotMatch(result.directEvidence,/UNREQUESTED/);
});
