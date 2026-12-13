import { analyzeLearningExample, appendLearningExample, readLearningLibrary } from "../src/learning-library.js";
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeWorldSimulation, buildWorldSimulationRoster, isWorldSimulationDue, filterWorldEventsVisibleToAll, buildWorldSimulationCharacterContext, createWorldLifeSystem, buildWorldSimulationRunKey, filterWorldPrivateMessagesByCooldown, canCharacterInitiateCall, rankCharacterKnownWorldEvents, getWorldSimulationRetryDelayMs , filterCurrentRelationshipChanges} from "../src/world-life.js";
import { createCityClock, skipCityClock, cityClockPending, cityClockNarrativePending } from "../src/city-clock.js";
import { advancePublicInvitations } from "../src/living-world/public-invitations-bridge.js";
import { limitProviderMessages } from "../src/story-context.js";
import {applyCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {advancePlayerGifts} from "../src/living-world/car-gift-flow.js";
import {advanceGiftSocialPosts} from "../src/city-social-gifts.js";
import { advanceLivePublicMovement } from "../src/living-world/live-executor.js";

const characters = [
  { id: "sofia", name: "София" },
  { id: "anna", name: "Анна" },
];

test("world simulation keeps only events and knowledge belonging to story characters", () => {
  const result = normalizeWorldSimulation({
    world_summary: "София встретилась с Анной.",
    per_character: {
      sofia: { current_activity: "В кафе", current_mood: "Воодушевлена", private_notes: "Секрет" },
      stranger: { current_activity: "Неизвестно" },
    },
    events: [{
      hours_ago: 2,
      description: "София и Анна встретились в кафе.",
      participant_ids: ["sofia", "anna", "unknown"],
      known_by: ["sofia", "unknown"],
      importance: 3,
    }],
    incoming_call: { character_id: "sofia", reason: "Хочет рассказать о встрече." },
  }, characters, 6);

  assert.equal(result.world_summary, "София встретилась с Анной.");
  assert.deepEqual(result.events[0].participant_ids, ["sofia", "anna"]);
  assert.deepEqual(result.events[0].known_by, ["sofia"]);
  assert.equal(result.per_character.sofia.current_activity, "В кафе");
  assert.equal(result.per_character.sofia.private_notes, undefined, "private notes are not accepted from the central simulator");
  assert.equal(result.per_character.stranger, undefined);
  assert.equal(result.incoming_call.character_id, "sofia");
});

test("private message paraphrases and short exact phrases are blocked from shared world events", () => {
  const result = normalizeWorldSimulation({
    world_summary: "Анна и София обсуждали встречу в кафе у вокзала в субботу.",
    events: [
      {
        description: "Анна и София обсуждали встречу в кафе у вокзала в субботу.",
        participant_ids: ["sofia", "anna"],
        known_by: ["sofia", "anna"],
      },
      {
        description: "София повторила Анне: Забыла ключи.",
        participant_ids: ["sofia", "anna"],
        known_by: ["sofia", "anna"],
      },
    ],
    private_messages: [
      { sender_character_id: "sofia", recipient_character_id: "anna", message_text: "Встреча назначена на субботу в кафе у вокзала" },
      { sender_character_id: "sofia", recipient_character_id: "anna", message_text: "Забыла ключи" },
    ],
  }, characters.map((character) => ({ ...character, age: 28 })), 4);
  assert.deepEqual(result.events, []);
  assert.equal(result.world_summary, "");
});

test("world simulation cannot grant knowledge to a nonparticipant", () => {
  const result = normalizeWorldSimulation({
    events: [{
      description: "София встретилась с Анной.",
      participant_ids: ["sofia"],
      known_by: ["sofia", "anna"],
    }],
  }, characters, 4);
  assert.deepEqual(result.events[0].participant_ids, ["sofia"]);
  assert.deepEqual(result.events[0].known_by, ["sofia"]);
});

test("world simulation clamps elapsed time, importance and relationship deltas", () => {
  const result = normalizeWorldSimulation({
    events: [{
      hours_ago: 100,
      description: "София и Анна встретились.",
      participant_ids: ["anna", "sofia"],
      known_by: ["anna", "sofia"],
      importance: 99,
    }],
    relationship_changes: [{
      character_id: "anna",
      target_character_id: "sofia",
      trust: 40,
      affection: -40,
      tension: 2,
      sexual_attraction: 0,
    }],
    incoming_call: { character_id: "not-a-character", reason: "bad id" },
  }, characters, 8);

  assert.equal(result.events[0].hours_ago, 8);
  assert.equal(result.events[0].importance, 5);
  assert.equal(result.relationship_changes[0].trust, 5);
  assert.equal(result.relationship_changes[0].affection, -5);
  assert.equal(result.incoming_call.character_id, null);
});

test("empty or invalid simulation is rejected", () => {
  assert.equal(normalizeWorldSimulation(null, characters, 6), null);
  const result = normalizeWorldSimulation({
    events: [{
      description: "Событие без участников",
      participant_ids: ["unknown"],
      known_by: [],
    }],
  }, characters, 6);
  assert.deepEqual(result.events, []);
});


test("world simulation roster includes the established male and female friend circles outside the active scene", () => {
  const roster = buildWorldSimulationRoster(
    [{ id: "anna", name: "Анна", age: 25 }],
    [
      { id: "sofia", name: "София", age: 27 },
      { id: "artem", name: "Артём", age: 30 },
      { id: "vlad", name: "Влад", age: 31 },
      { id: "dmitry", name: "Дмитрий", age: 29 },
      { id: "ilya", name: "Илья", age: 28 },
      { id: "alina", name: "Алина", age: 27 },
      { id: "victoria", name: "Виктория", age: 26 },
      { id: "darya", name: "Дарья", age: 25 },
      { id: "suzy", name: "Сьюзи", age: 24 },
      { id: "minor", name: "Илья", age: 17 },
    ]
  );
  assert.deepEqual(roster.map((character) => character.id), [
    "anna", "sofia", "artem", "vlad", "dmitry", "ilya", "alina", "victoria", "darya", "suzy",
  ]);
});

test("world simulation advances after two hours, not only after six", () => {
  const now = Date.parse("2026-12-04T12:00:00.000Z");
  assert.equal(isWorldSimulationDue("2026-12-04T09:59:59.000Z", now), true);
  assert.equal(isWorldSimulationDue("2026-12-04T10:00:00.000Z", now), true);
  assert.equal(isWorldSimulationDue("2026-12-04T10:00:01.000Z", now), false);
  assert.equal(isWorldSimulationDue(null, now), true);
});

test("world simulation retry backoff grows exponentially and is capped", () => {
  assert.equal(getWorldSimulationRetryDelayMs(0), 30 * 60_000);
  assert.equal(getWorldSimulationRetryDelayMs(1), 30 * 60_000);
  assert.equal(getWorldSimulationRetryDelayMs(2), 60 * 60_000);
  assert.equal(getWorldSimulationRetryDelayMs(3), 120 * 60_000);
  assert.equal(getWorldSimulationRetryDelayMs(4), 240 * 60_000);
  assert.equal(getWorldSimulationRetryDelayMs(5), 360 * 60_000);
  assert.equal(getWorldSimulationRetryDelayMs(99), 360 * 60_000);
});


test("shared world simulator receives only events known by every active story character", () => {
  const events = [
    { description: "Публичная встреча", known_by: ["sofia", "anna"] },
    { description: "Частный телефонный разговор", known_by: ["sofia"] },
    { description: "Секрет Анны", known_by: ["anna"] },
    { description: "Событие с неполным списком знания", known_by: [] },
  ];
  assert.deepEqual(
    filterWorldEventsVisibleToAll(events, ["sofia", "anna"]).map((event) => event.description),
    ["Публичная встреча"]
  );
});

test("shared world simulator does not treat an unknown event as public", () => {
  assert.deepEqual(filterWorldEventsVisibleToAll([{ description: "unknown" }], ["sofia", "anna"]), []);
  assert.deepEqual(filterWorldEventsVisibleToAll([{ description: "event", known_by: ["sofia"] }], []), []);
});


test("shared world simulation roster excludes secrets, backstory, and private relationship data", () => {
  const context = buildWorldSimulationCharacterContext({
    id: "sofia-1",
    name: "София",
    age: 28,
    profession: "Врач",
    personality: "Самостоятельная и решительная",
    gender: "женский",
    secrets: "Секретный факт",
    backstory: "Личная биография",
    relationship: "Частное соглашение",
    attraction_preferences: "Приватные предпочтения",
  });
  assert.deepEqual(context, {
    id: "sofia-1",
    name: "София",
    age: 28,
    profession: "Врач",
    personality: "Самостоятельная и решительная",
    gender: "женский",
    goals: "",
    initiative: 8,
    behavior_rules: "",
  });
  assert.equal("secrets" in context, false);
  assert.equal("backstory" in context, false);
  assert.equal("relationship" in context, false);
});



test("world simulation applies relationship changes only after a concrete shared event", () => {
  const result = normalizeWorldSimulation({
    events: [{
      description: "София и Анна встретились.",
      participant_ids: ["sofia", "anna"],
      known_by: ["sofia", "anna"],
      hours_ago: 1,
    }],
    relationship_changes: [
      { character_id: "sofia", target_character_id: "anna", affection: 2, sexual_attraction: 3 },
      { character_id: "sofia", target_character_id: "outsider", affection: 5 },
    ],
  }, [
    { id: "sofia", name: "София", age: 28 },
    { id: "anna", name: "Анна", age: 26 },
    { id: "outsider", name: "Виктор", age: 30 },
  ], 2);
  assert.equal(result.relationship_changes.length, 1);
  assert.equal(result.relationship_changes[0].target_character_id, "anna");
});

test("world simulation never changes sexual attraction for a character under 18", () => {
  const result = normalizeWorldSimulation({
    events: [{
      description: "София и Анна поговорили.",
      participant_ids: ["sofia", "anna"],
      known_by: ["sofia", "anna"],
    }],
    relationship_changes: [{
      character_id: "sofia",
      target_character_id: "anna",
      affection: 1,
      sexual_attraction: 5,
    }],
  }, [
    { id: "sofia", name: "София", age: 28 },
    { id: "anna", name: "Анна", age: 17 },
  ], 2);
  assert.equal(result.relationship_changes[0].affection, 1);
  assert.equal(result.relationship_changes[0].sexual_attraction, 0);
});

test("world simulation removes duplicate events from history and from the same batch", () => {
  const duplicate = {
    description: "София встретилась с Анной в кафе.",
    participant_ids: ["sofia", "anna"],
    known_by: ["sofia", "anna"],
  };
  const result = normalizeWorldSimulation({
    events: [
      duplicate,
      { ...duplicate, description: "София встретилась с Анной в кафе!" },
      { description: "София поговорила с Анной по телефону.", participant_ids: ["sofia", "anna"], known_by: ["sofia"] },
    ],
  }, characters, 4, [duplicate]);
  assert.equal(result.events.length, 1);
  assert.match(result.events[0].description, /по телефону/);
});

test("invalid early events do not consume the four-event output limit", () => {
  const result = normalizeWorldSimulation({
    events: [
      { description: "", participant_ids: ["sofia"] },
      { description: "Событие 1", participant_ids: ["sofia"] },
      { description: "Событие 2", participant_ids: ["sofia"] },
      { description: "Событие 3", participant_ids: ["sofia"] },
      { description: "Событие 4", participant_ids: ["sofia"] },
      { description: "Событие 5", participant_ids: ["sofia"] },
    ],
  }, characters, 4);
  assert.equal(result.events.length, 4);
  assert.equal(result.events[3].description, "Событие 4");
});


test("character world context reads the shared world ledger, not the current story ledger", async () => {
  const calls = [];
  const db = async (table, params) => {
    calls.push({ table, params });
    if (table === "bot_world_states") {
      return [{
        world_state: {
          world_summary: "Общий мир",
          per_character: { sofia: { current_activity: "Работает в клинике" } },
        },
        last_simulated_at: "2026-12-04T10:00:00.000Z",
      }];
    }
    if (table === "bot_world_events") {
      return [{
        description: "София встретилась с Анной в клинике.",
        known_by: ["sofia", "anna"],
        occurred_at: "2026-12-04T09:00:00.000Z",
      }];
    }
    return [];
  };
  const system = createWorldLifeSystem({
    db,
    groq: async () => null,
    withChatLock: async (_chatId, task) => task(),
    loadStoryForChat: async () => null,
    logger: { error() {}, warn() {}, info() {} },
  });

  const context = await system.getCharacterContext("world-uuid", "sofia");

  assert.match(context, /Работает в клинике/);
  assert.match(context, /София встретилась с Анной/);
  assert.deepEqual(calls.map((call) => call.table), ["bot_world_states", "bot_world_events", "bot_world_events", "bot_character_private_messages"]);
  assert.deepEqual(calls.map((call) => call.params.world_id), ["eq.world-uuid", "eq.world-uuid", "eq.world-uuid", "eq.world-uuid"]);
  assert.ok(calls.filter(call=>call.table==="bot_world_events").every(call=>call.params.known_by==='cs.["sofia"]'));
  assert.equal(calls.some((call) => "story_id" in call.params), false);
});


test("reconcileStoryFacts upserts archived facts into the shared world ledger idempotently", async () => {
  const events = new Map();
  const calls = [];
  const db = async (table, params = {}, method = "GET", body, prefer) => {
    calls.push({ table, params, method, prefer });
    if (table === "story_fact_archive" && method === "GET") {
      return params.offset === "0" ? [{
        fact_key: "fact-1",
        fact: "Анна рассказала Софии о встрече.",
        occurred_at: "2026-12-03T12:00:00.000Z",
        participant_ids: ["anna", "sofia"],
        known_by: ["anna", "sofia"],
        importance: 3,
      }] : [];
    }
    if (table === "bot_world_events" && method === "POST") {
      const inserted = [];
      for (const row of body) {
        events.set(row.event_key, row);
        inserted.push(row);
      }
      return inserted;
    }
    return [];
  };
  const system = createWorldLifeSystem({
    db,
    groq: async () => null,
    withChatLock: async (_chatId, task) => task(),
    loadStoryForChat: async () => null,
    logger: { error() {}, warn() {}, info() {} },
  });
  const story = { id: "story-1", world_id: "world-1" };

  const first = await system.reconcileStoryFacts(story);
  const second = await system.reconcileStoryFacts(story);

  assert.deepEqual(first, { total: 1, upserted: 1 });
  assert.deepEqual(second, { total: 1, upserted: 1 });
  assert.equal(events.size, 1);
  const event = [...events.values()][0];
  assert.equal(event.event_type, "story_fact");
  assert.deepEqual(event.known_by, ["anna", "sofia"]);
  assert.ok(calls.some((call) => call.prefer === "resolution=merge-duplicates,return=representation"));
});


test("world simulation run keys are stable across retries and change after a committed checkpoint", () => {
  const first = buildWorldSimulationRunKey("world-1", "story-1", "2026-12-04T10:00:00.000Z");
  const retry = buildWorldSimulationRunKey("world-1", "story-1", "2026-12-04T10:00:00.000Z");
  const next = buildWorldSimulationRunKey("world-1", "story-1", "2026-12-04T12:00:00.000Z");
  assert.equal(first, retry);
  assert.notEqual(first, next);
  assert.throws(() => buildWorldSimulationRunKey("", "story-1", "2026-12-04T10:00:00.000Z"));
});


test("private messages are limited to known adult characters and kept separate from public events", () => {
  const result = normalizeWorldSimulation({
    events: [{
      description: "София и Анна встретились.",
      participant_ids: ["sofia", "anna"],
      known_by: ["sofia", "anna"],
    }],
    private_messages: [
      { sender_character_id: "sofia", recipient_character_id: "anna", message_text: "Буду через десять минут.", hours_ago: 1 },
      { sender_character_id: "sofia", recipient_character_id: "minor", message_text: "Привет." },
      { sender_character_id: "sofia", recipient_character_id: "unknown", message_text: "Привет." },
      { sender_character_id: "sofia", recipient_character_id: "sofia", message_text: "Самой себе." },
    ],
  }, [
    { id: "sofia", name: "София", age: 28 },
    { id: "anna", name: "Анна", age: 26 },
    { id: "minor", name: "Несовершеннолетний", age: 17 },
  ], 2);
  assert.equal(result.private_messages.length, 1);
  assert.equal(result.private_messages[0].message_text, "Буду через десять минут.");
  assert.equal(result.events.length, 1);
  assert.equal(JSON.stringify(result.events).includes("Буду через десять минут"), false);
});

test("private message content is visible only to its sender and recipient", async () => {
  const db = async (table, params = {}) => {
    if (table === "bot_world_states") return [{ world_state: {}, last_simulated_at: null }];
    if (table === "bot_world_events") return [];
    if (table === "bot_character_private_messages") {
      return String(params.or || "").includes("sofia")
        ? [{
            sender_character_id: "anna",
            recipient_character_id: "sofia",
            message_text: "Это личное сообщение.",
            sent_at: "2026-12-04T10:00:00.000Z",
          }]
        : [];
    }
    if (table === "characters") return [
      { id: "anna", name: "Анна" },
      { id: "sofia", name: "София" },
    ];
    return [];
  };
  const system = createWorldLifeSystem({
    db,
    groq: async () => null,
    withChatLock: async (_chatId, task) => task(),
    loadStoryForChat: async () => null,
    logger: { error() {}, warn() {}, info() {} },
  });
  const recipientContext = await system.getCharacterContext("world-uuid", "sofia");
  assert.match(recipientContext, /Это личное сообщение/);
  const outsiderContext = await system.getCharacterContext("world-uuid", "vlad");
  assert.doesNotMatch(outsiderContext, /Это личное сообщение/);
});


test("world simulation context preserves owner-defined goals, initiative and behavior rules", async () => {
  const context = buildWorldSimulationCharacterContext({
    id: "anna",
    name: "Анна",
    age: 30,
    goals: "Открыть собственную клинику.",
    initiative: 10,
    behavior_rules: "Не принимает решения за других.",
  });
  assert.equal(context.goals, "Открыть собственную клинику.");
  assert.equal(context.initiative, 10);
  assert.equal(context.behavior_rules, "Не принимает решения за других.");
});

test("world simulation clamps character initiative to the supported range", () => {
  const context = buildWorldSimulationCharacterContext({
    id: "anna",
    name: "Анна",
    age: 30,
    initiative: 99,
  });
  assert.equal(context.initiative, 10);
});


test("private message content is removed from shared world events and summaries", () => {
  const secret = "Завтра я тайно встречусь с тобой возле старого вокзала.";
  const result = normalizeWorldSimulation({
    world_summary: "Анна написала Софии: " + secret,
    per_character: {
      anna: { private_notes: secret, current_activity: "Работает в клинике" },
    },
    events: [{
      description: "Анна отправила Софии сообщение: " + secret,
      participant_ids: ["anna", "sofia"],
      known_by: ["anna", "sofia"],
    }],
    private_messages: [{
      sender_character_id: "anna",
      recipient_character_id: "sofia",
      message_text: secret,
    }],
  }, [
    { id: "anna", name: "Анна", age: 26 },
    { id: "sofia", name: "София", age: 28 },
  ], 2);
  assert.equal(result.world_summary, "");
  assert.equal(result.per_character.anna.private_notes, undefined, "private notes are excluded from central simulation output");
  assert.equal(result.per_character.anna.current_activity, "Работает в клинике");
  assert.equal(result.events.length, 0);
  assert.equal(result.private_messages[0].message_text, secret);
});


test("private-message cooldown is shared by both directions of a character pair", () => {
  const now = Date.parse("2026-12-04T12:00:00.000Z");
  const first = { sender_character_id: "sofia", recipient_character_id: "anna", message_text: "Первое" };
  const reverse = { sender_character_id: "anna", recipient_character_id: "sofia", message_text: "Ответ" };
  const result = filterWorldPrivateMessagesByCooldown([first, reverse], {}, now);
  assert.deepEqual(result.messages, [first]);
  assert.equal(result.cooldowns["anna:sofia"], new Date(now).toISOString());

  const blocked = filterWorldPrivateMessagesByCooldown(
    [reverse],
    result.cooldowns,
    now + 5 * 60 * 60_000
  );
  assert.equal(blocked.messages.length, 0);

  const allowed = filterWorldPrivateMessagesByCooldown(
    [reverse],
    result.cooldowns,
    now + 6 * 60 * 60_000
  );
  assert.deepEqual(allowed.messages, [reverse]);
});

test("private-message cooldown pruning drops stale and future timestamps", () => {
  const now = Date.parse("2026-12-04T12:00:00.000Z");
  const result = filterWorldPrivateMessagesByCooldown([], {
    stale: "2026-11-01T00:00:00.000Z",
    future: "2026-12-05T00:00:00.000Z",
    recent: "2026-12-04T11:00:00.000Z",
  }, now);
  assert.deepEqual(Object.keys(result.cooldowns), ["recent"]);
});

test("a character cannot initiate another autonomous call during their personal cooldown", () => {
  const now = Date.parse("2026-12-04T12:00:00.000Z");
  assert.equal(canCharacterInitiateCall("2026-12-03T13:00:00.000Z", now), false);
  assert.equal(canCharacterInitiateCall("2026-12-03T11:59:59.000Z", now), true);
  assert.equal(canCharacterInitiateCall(null, now), true);
});


test("relationship deltas survive retries when their event was already persisted", () => {
  const event = {
    description: "София и Анна встретились в кафе.",
    participant_ids: ["sofia", "anna"],
    known_by: ["sofia", "anna"],
    hours_ago: 1,
  };
  const result = normalizeWorldSimulation({
    events: [event],
    relationship_changes: [{
      character_id: "sofia",
      target_character_id: "anna",
      affection: 2,
      reason: "Встреча укрепила доверие.",
    }],
  }, [
    { id: "sofia", name: "София", age: 28 },
    { id: "anna", name: "Анна", age: 26 },
  ], 2, [event]);

  assert.deepEqual(result.events, [], "the duplicate event should not be inserted again");
  assert.equal(result.relationship_changes.length, 1, "the relationship delta must remain eligible on retry");
  assert.equal(result.relationship_changes[0].affection, 2);
});

test("world simulation applies relationship deltas before checkpoint and retries safely after checkpoint failure", async () => {
  const oldTimestamp = new Date(Date.now() - 3 * 60 * 60_000).toISOString();
  const story = {
    id: "story-1",
    world_id: "world-1",
    title: "Тест непрерывного мира",
    characters: [
      { id: "sofia", name: "София", age: 28 },
      { id: "anna", name: "Анна", age: 26 },
    ],
  };
  const event = {
    description: "София и Анна встретились в кафе.",
    participant_ids: ["sofia", "anna"],
    known_by: ["sofia", "anna"],
    hours_ago: 1,
  };
  const modelResult = {
    world_summary: "София и Анна встретились.",
    per_character: {},
    events: [event],
    private_messages: [],
    relationship_changes: [{
      character_id: "sofia",
      target_character_id: "anna",
      affection: 2,
      reason: "Встреча укрепила доверие.",
    }],
    incoming_call: null,
  };
  const persistedEvents = [];
  const operations = [];
  let checkpointFailuresRemaining = 1;
  let worldStateRow = {
    world_id: "world-1",
    last_simulated_at: oldTimestamp,
    world_state: {},
  };
  let relationshipRow = {
    id: "relationship-1",
    character_id: "sofia",
    target_character_id: "anna",
    trust: 50,
    affection: 10,
    tension: 0,
    sexual_attraction: 0,
    trust_manual: false,
    affection_manual: false,
    tension_manual: false,
    sexual_attraction_manual: false,
    history: "",
  };

  const db = async (table, params = {}, method = "GET", body = null) => {
    if (table === "bot_world_accounts") return [{world_id:story.world_id}];
    if (table === "bot_chat_state" && method === "GET") {
      return [{ chat_id: "123", active_story_id: "story-1" }];
    }
    if (table === "bot_world_states" && method === "GET") return [worldStateRow];
    if (table === "bot_world_events" && method === "GET") return persistedEvents;
    if (table === "messages" && method === "GET") return [];
    if (table === "bot_world_events" && method === "POST") {
      for (const row of body || []) {
        if (!persistedEvents.some((item) => item.event_key === row.event_key)) persistedEvents.push(row);
      }
      return body || [];
    }
    if (table === "character_relationships" && method === "GET") return relationshipRow ? [relationshipRow] : [];
    if (table === "character_relationships" && method === "POST") {
      operations.push("relationship-insert");
      relationshipRow = { id: "relationship-created", ...body };
      return [relationshipRow];
    }
    if (table === "character_relationships" && method === "PATCH") {
      operations.push("relationship");
      relationshipRow = { ...relationshipRow, ...body };
      return [relationshipRow];
    }
    if (table === "bot_world_states" && method === "PATCH") {
      operations.push("checkpoint");
      if (checkpointFailuresRemaining > 0) {
        checkpointFailuresRemaining -= 1;
        throw new Error("Simulated checkpoint write failure");
      }
      worldStateRow = { ...worldStateRow, ...body };
      return [worldStateRow];
    }
    return [];
  };
  const system = createWorldLifeSystem({
    db,
    groq: {
      chat: {
        completions: {
          create: async () => ({
            choices: [{ message: { content: JSON.stringify(modelResult) } }],
          }),
        },
      },
    },
    withChatLock: async (_key, task) => task(),
    loadStoryForChat: async () => story,
    loadWorldCharacters: async () => story.characters,
    getRelationshipSettingsContext: async () => "",
    logger: { error() {}, warn() {}, log() {} },
  });

  await system.tick();
  assert.equal(relationshipRow.affection, 12, "first attempt must apply the relationship delta");
  assert.ok(relationshipRow.history.includes("worldlife:world-1:story-1:"));
  assert.equal(worldStateRow.last_simulated_at, oldTimestamp, "failed checkpoint must remain unadvanced");
  assert.deepEqual(operations.slice(0, 2), ["relationship", "checkpoint"]);

  await system.tick();
  assert.equal(relationshipRow.affection, 12, "retry must not apply the same relationship delta twice");
  assert.equal(operations.at(-1), "checkpoint", "retry should complete the checkpoint after recognizing the marker");
  assert.notEqual(worldStateRow.last_simulated_at, oldTimestamp, "successful retry must advance the checkpoint");

  // Simulate a valid directed pair that has never been initialized. A later
  // simulation cycle must create the row rather than silently dropping the
  // relationship delta.
  relationshipRow = null;
  worldStateRow.last_simulated_at = oldTimestamp;
  await system.tick();
  assert.equal(relationshipRow.affection, 2, "new relationship row must include the first simulation delta");
  assert.ok(relationshipRow.history.includes("worldlife:world-1:story-1:"), "new row must carry the idempotency marker");
  assert.ok(operations.includes("relationship-insert"));
});


test("central world simulation cannot read or rewrite per-character private notes, and context cache refreshes after commit", async () => {
  const oldTimestamp = new Date(Date.now() - 3 * 60 * 60_000).toISOString();
  const story = {
    id: "story-private-state",
    world_id: "world-private-state",
    title: "Тест приватного состояния",
    characters: [
      { id: "sofia", name: "София", age: 27 },
      { id: "anna", name: "Анна", age: 26 },
    ],
  };
  const event = {
    description: "София и Анна встретились в кафе.",
    participant_ids: ["sofia", "anna"],
    known_by: ["sofia", "anna"],
    importance: 2,
    hours_ago: 1,
  };
  const modelResult = {
    world_summary: "София и Анна встретились.",
    per_character: {
      sofia: {
        current_activity: "Новое состояние Софии",
        private_notes: "Посторонняя тайна, которую нельзя сохранять",
      },
    },
    events: [event],
    private_messages: [],
    relationship_changes: [],
    incoming_call: null,
  };
  const eventRows = [{
    description: "Частное событие Софии, известное только ей.",
    participant_ids: ["sofia"],
    known_by: ["sofia"],
    occurred_at: "2026-12-04T08:00:00.000Z",
    importance: 3,
  }];
  let modelRequest = null;
  let midSimulationContext = "";
  let worldStateRow = {
    world_id: "world-private-state",
    last_simulated_at: oldTimestamp,
    world_state: {
      world_summary: "Старое состояние мира",
      per_character: {
        sofia: {
          current_activity: "Старое состояние Софии",
          private_notes: "Только Софии",
        },
      },
    },
  };
  let system;

  const db = async (table, params = {}, method = "GET", body = null) => {
    if (table === "bot_world_accounts") return [{world_id:story.world_id}];
    if (table === "bot_chat_state" && method === "GET") {
      return [{ chat_id: "123", active_story_id: story.id }];
    }
    if (table === "bot_world_states" && method === "GET") return [worldStateRow];
    if (table === "bot_world_events" && method === "GET") return eventRows;
    if (table === "messages" && method === "GET") return [];
    if (table === "bot_character_private_messages" && method === "GET") return [];
    if (table === "characters" && method === "GET") return [];
    if (table === "bot_world_events" && method === "POST") {
      eventRows.push(...(body || []));
      midSimulationContext = await system.getCharacterContext("world-private-state", "sofia");
      return body || [];
    }
    if (table === "bot_world_states" && method === "PATCH") {
      worldStateRow = { ...worldStateRow, ...body };
      return [worldStateRow];
    }
    return [];
  };

  system = createWorldLifeSystem({
    db,
    groq: {
      chat: {
        completions: {
          create: async (request) => {
            modelRequest = request;
            return {
              choices: [{ message: { content: JSON.stringify(modelResult) } }],
            };
          },
        },
      },
    },
    withChatLock: async (_key, task) => task(),
    loadStoryForChat: async () => story,
    loadWorldCharacters: async () => story.characters,
    getRelationshipSettingsContext: async () => "",
    logger: { error() {}, warn() {}, log() {} },
  });

  const initialContext = await system.getCharacterContext("world-private-state", "sofia");
  assert.match(initialContext, /Старое состояние Софии/);
  assert.match(initialContext, /Только Софии/);
  assert.match(initialContext, /Частное событие Софии/, "the owner character can still recall their own private event");

  await system.tick();

  const promptText = JSON.stringify(modelRequest.messages);
  assert.doesNotMatch(promptText, /Только Софии/);
  assert.doesNotMatch(promptText, /Частное событие Софии/, "the shared simulator must not receive character-scoped events");
  assert.doesNotMatch(promptText, /Посторонняя тайна/);
  assert.match(midSimulationContext, /Старое состояние Софии/, "a concurrent read may temporarily see the pre-commit state");
  assert.match(midSimulationContext, /Только Софии/);

  const refreshedSofiaContext = await system.getCharacterContext("world-private-state", "sofia");
  assert.match(refreshedSofiaContext, /Новое состояние Софии/, "post-commit context must not remain cached as stale");
  assert.match(refreshedSofiaContext, /Только Софии/, "the character's existing private notes remain private and persistent");
  assert.doesNotMatch(refreshedSofiaContext, /Посторонняя тайна/, "the central simulator cannot overwrite private notes");
  const annaContext = await system.getCharacterContext("world-private-state", "anna");
  assert.doesNotMatch(annaContext, /Только Софии/, "another character must not receive Sofia's private notes");
});


test("world-life recall ranks relevant older events while enforcing character knowledge", () => {
  const events = [
    { description: "София купила кофе.", known_by: ["sofia"], importance: 5, occurred_at: "2026-12-04T10:00:00Z" },
    { description: "София и Макс договорились о поездке в субботу.", known_by: ["sofia"], importance: 2, occurred_at: "2026-11-01T10:00:00Z" },
    { description: "Анна тайно встретилась с Дмитрием.", known_by: ["anna"], importance: 5, occurred_at: "2026-12-04T11:00:00Z" },
  ];
  const selected = rankCharacterKnownWorldEvents(events, "sofia", "Что решили насчёт поездки?", 10);
  assert.equal(selected.length, 2, "one relevant event plus a small recent-memory baseline");
  assert.match(selected[0].description, /договорились о поездке/);
  assert.ok(selected.some((event) => /купила кофе/.test(event.description)));
  assert.ok(selected.every((event) => !/Анна тайно/.test(event.description)));
});


test("invalid world simulation JSON is retried once and then deferred with persistent backoff", async () => {
  const oldTimestamp = new Date(Date.now() - 3 * 60 * 60_000).toISOString();
  const story = {
    id: "story-invalid-json",
    world_id: "world-invalid-json",
    title: "Тест повторной генерации",
    characters: [{ id: "sofia", name: "София", age: 28 }],
  };
  let worldStateRow = {
    world_id: story.world_id,
    last_simulated_at: oldTimestamp,
    world_state: {},
  };
  let generationCalls = 0;
  const db = async (table, params = {}, method = "GET", body = null) => {
    if (table === "bot_world_accounts") return [{world_id:story.world_id}];
    if (table === "bot_chat_state" && method === "GET") {
      return [{ chat_id: "123", active_story_id: story.id }];
    }
    if (table === "bot_world_states" && method === "GET") return [worldStateRow];
    if (table === "bot_world_events" && method === "GET") return [];
    if (table === "bot_world_states" && method === "PATCH") {
      worldStateRow = { ...worldStateRow, ...body };
      return [];
    }
    return [];
  };
  const system = createWorldLifeSystem({
    db,
    groq: {
      chat: {
        completions: {
          create: async () => {
            generationCalls += 1;
            return { choices: [{ finish_reason: "length", message: { content: "{ invalid" } }] };
          },
        },
      },
    },
    withChatLock: async (_key, task) => task(),
    loadStoryForChat: async () => story,
    loadWorldCharacters: async () => story.characters,
    logger: { error() {}, warn() {}, log() {} },
  });

  await system.tick();
  assert.equal(generationCalls, 2, "one malformed response triggers exactly one retry");
  assert.equal(worldStateRow.last_simulated_at, oldTimestamp, "failed simulation must not advance the checkpoint");
  assert.equal(worldStateRow.world_state.simulation_failure_count, 1);
  assert.ok(Date.parse(worldStateRow.world_state.simulation_retry_after) > Date.now());

  await system.tick();
  assert.equal(generationCalls, 2, "retry backoff prevents another provider request on the next 15-minute tick");
});

test("world simulation rejects events and state that rename registered people", () => {
  const roster = [
    { id: "sofia", name: "София", age: 28 },
    { id: "dmitry", name: "Дмитрий", age: 30 },
  ];
  const normalized = normalizeWorldSimulation({
    world_summary: "Алексей (Макс) встретился с Дерекс (Дмитрий).",
    per_character: {
      sofia: {
        current_activity: "Разговаривает с Алексей (Макс).",
        current_mood: "Спокойна",
        current_goal: "Встретиться с Дерекс (Дмитрий).",
        location: "Кафе",
      },
    },
    events: [{
      description: "Алексей (Макс) и Дерекс (Дмитрий) пришли в кафе.",
      participant_ids: ["sofia", "dmitry"],
      known_by: ["sofia", "dmitry"],
      hours_ago: 1,
    }],
  }, roster, 2);
  assert.deepEqual(normalized.events, []);
  assert.equal(normalized.world_summary, "");
  assert.equal(normalized.per_character.sofia.current_activity, "");
  assert.equal(normalized.per_character.sofia.current_goal, "");
  assert.equal(normalized.per_character.sofia.current_mood, "Спокойна");
});

test("world simulation defers when the owner is interacting, and central context is scoped to the full expanded roster", async () => {
  const story={id:"story",world_id:"world",title:"Test",characters:[{id:"sofia",name:"София",age:27}]};
  const outsiders=[{id:"dmitry",name:"Дмитрий",age:30}];
  const event={description:"PRIVATE_SOFIA_EVENT",participant_ids:["sofia"],known_by:["sofia"]};
  let ready=false,requests=0,writes=0,loads=0;
  const system=createWorldLifeSystem({
    db:async(table,query,method="GET")=>{
      if(method!=="GET"){writes++;return [{}];}
      if (table === "bot_world_accounts") return [{world_id:story.world_id}];
      if(table==="bot_chat_state")return [{chat_id:"123",active_story_id:story.id}];
      if(table==="bot_world_states")return [{world_state:{},last_simulated_at:new Date(Date.now()-3*3600000).toISOString()}];
      if(table==="bot_world_events")return [event];
      return [];
    },
    withChatLock:async(_key,fn)=>fn(),
    canSimulate:async()=>ready,
    loadStoryForChat:async()=>{loads++;return story;},
    loadWorldCharacters:async()=>outsiders,
    groq:{chat:{completions:{create:async request=>{
      requests++;
      assert.match(JSON.stringify(request.messages),/Дмитрий/);
      assert.doesNotMatch(JSON.stringify(request.messages),/PRIVATE_SOFIA_EVENT/);
      ready=false;
      return {choices:[{message:{content:JSON.stringify({events:[],per_character:{}})}}]};
    }}}},
    logger:{log(){},warn(){},error(){}}
  });
  await system.tick();
  assert.equal(loads,0);assert.equal(requests,0);assert.equal(writes,0);
  ready=true;
  await system.tick();
  assert.equal(loads,1);assert.equal(requests,1);assert.equal(writes,0,"no state changes after player activity interrupts generation");
});

test("public location IDs are validated separately from private location text",()=>{
  const result=normalizeWorldSimulation({per_character:{
    sofia:{location:"Личное место",public_location_id:"cafe"},
    anna:{location:"Ресторан",public_location_id:"home"},
    stranger:{public_location_id:"park"}
  }},characters,2);
  assert.equal(result.per_character.sofia.public_location_id,"cafe");
  assert.equal(result.per_character.anna.public_location_id,"");
  assert.equal(result.per_character.stranger,undefined);
});

test("relationship changes require a current-run event and a unique direction",()=>{
 const a={character_id:"s",target_character_id:"d",affection:2},b={character_id:"d",target_character_id:"s",trust:1},c={character_id:"s",target_character_id:"a",trust:1};
 assert.deepEqual(filterCurrentRelationshipChanges([a,b,c],[]),[]);
 assert.deepEqual(filterCurrentRelationshipChanges([a,a,b,c],[{participant_ids:["s","d"]}]),[a,b]);
});

test("a committed city call survives a restart and an obsolete intent is discarded", async () => {
  const character = { id: "sofia", name: "София", age: 28 };
  const story = { id: "story-1", world_id: "world-1", characters: [character] };
  let activeStoryId = story.id;
  let state = { last_simulated_at: new Date(Date.now() - 3 * 60 * 60_000).toISOString(), world_state: {} };
  let generationCount = 0;
  let failAfterCheckpoint = true;
  const attempts = [];
  const db = async (table, _params, method = "GET", body) => {
    if (table === "bot_world_accounts") return [{world_id:story.world_id}];
    if (table === "bot_chat_state") return [{ chat_id: "123", active_story_id: activeStoryId }];
    if (table === "characters") return [character];
    if (table !== "bot_world_states") return [];
    if (method === "PATCH") {
      state = { ...state, ...structuredClone(body) };
      if (failAfterCheckpoint && body.last_simulated_at) {
        failAfterCheckpoint = false;
        throw new Error("Connection interrupted after commit");
      }
    }
    return [structuredClone(state)];
  };
  const createSystem = () => createWorldLifeSystem({
    db,
    withChatLock: async (_key, task) => task(),
    loadStoryForChat: async (_chatId, id) => ({ ...story, id }),
    phone: {
      initiateIncomingCall: async (_chatId, caller, _story, isCurrent, reason, id) => {
        assert.equal(await isCurrent(), true);
        attempts.push({ caller, reason, id });
        return true;
      },
    },
    groq: { chat: { completions: { create: async () => {
      generationCount++;
      return { choices: [{ message: { content: JSON.stringify({
        world_summary: "День прошёл спокойно.",
        per_character: {},
        events: [],
        incoming_call: { character_id: character.id, reason: "Хочет обсудить встречу." },
      }) } }] };
    } } } },
    logger: { error() {}, warn() {}, log() {} },
  });

  await createSystem().tick();
  const intent = state.world_state.pending_incoming_call;
  assert.ok(intent?.callId);
  assert.deepEqual(attempts, []);

  await createSystem().tick();
  assert.equal(generationCount, 1);
  assert.deepEqual(attempts, [{ caller: character, reason: intent.reason, id: intent.callId }]);
  assert.equal(state.world_state.pending_incoming_call, undefined);
  assert.ok(state.world_state.last_contact_at);

  state.world_state.pending_incoming_call = intent;
  activeStoryId = "story-2";
  await createSystem().tick();
  assert.equal(state.world_state.pending_incoming_call, undefined);
  assert.equal(attempts.length, 1);
});

test("Sofia compares a confirmed ending with her own long-term memory in a separate request", async () => {
  const started = new Date(Date.now() - 3 * 60 * 60_000).toISOString();
  const prior = "Раньше София избегала обсуждать границы заранее.";
  const priorLesson = "С Романом полезно заранее спросить, удобно ли говорить.";
  const learned = "Теперь София с Романом спокойно обсуждает границы заранее.";
  const current = "София и Роман заранее обсудили, что им комфортно.";
  const story = {
    id: "story-1", world_id: "world-1", title: "Тест памяти",
    characters: [{ id: "sofia", name: "София", age: 28 }, { id: "roman", name: "Роман", age: 32 }],
  };
  let row = {
    world_id: "world-1", last_simulated_at: started, world_state: {
      sofia_private_encounters: [{
        zoneId: "gymshower", sofiaId: "sofia", participants: [{ id: "roman", name: "Роман" }],
        startedAt: started, lastSeenAt: started, recordedAt: started, endedAt: null, intimate: true,
        sofiaLessons: [priorLesson],
      }],
    },
  };
  const requests = [];
  const memoryReads = [];
  const system = createWorldLifeSystem({
    db: async (table, params, method = "GET", body) => {
      if (table === "bot_world_accounts") return [{world_id:story.world_id}];
      if (table === "bot_chat_state") return [{ chat_id: "123", active_story_id: "story-1" }];
      if (table === "bot_world_states") {
        if (method === "PATCH") row = { ...row, ...body };
        return [row];
      }
      return [];
    },
    groq: { chat: { completions: { create: async request => {
      requests.push(request);
      const response = requests.length === 1 ? {
        per_character: { sofia: { public_location_id: "gym" }, roman: { public_location_id: "gym" } },
        sofia_private_scene: {
          zone_id: "gymshower", participant_ids: ["sofia", "roman"], consent: true,
          intimacy: "finished", summary: current, sofia_lesson: "Не использовать вывод общего симулятора.",
        },
      } : { lesson: learned };
      return { choices: [{ message: { content: JSON.stringify(response) } }] };
    } } } },
    withChatLock: async (_key, task) => task(),
    loadStoryForChat: async () => story,
    loadSofiaLearningMemory: async (...args) => {
      memoryReads.push(args);
      return { autobiographical: [prior], archived: "" };
    },
    logger: { error() {}, warn() {}, log() {} },
  });
  await system.tick();
  assert.equal(requests.length, 2);
  assert.deepEqual(memoryReads, [["story-1", "sofia", "123", current, "world-1"]]);
  assert.doesNotMatch(JSON.stringify(requests[0].messages), /избегала обсуждать|заранее спросить/);
  const input = JSON.parse(requests[1].messages[1].content);
  assert.deepEqual(input.longTermMemory.autobiographical, [prior]);
  assert.match(input.priorEpisodeLessons, /заранее спросить/);
  assert.deepEqual(row.world_state.sofia_private_encounters[0].sofiaLessons, [priorLesson, learned]);
});

test("simulation retains exact public map labels when the provider omits the location ID", () => {
  const update = value => normalizeWorldSimulation({ per_character: { sofia: value }, events: [] }, characters, 2).per_character.sofia;
  assert.equal(update({ location: "Кафе", public_location_id: "" }).public_location_id, "cafe");
  assert.equal(update({ location: "возле кафе" }).public_location_id, "");
  assert.equal(update({ location: "Кафе", private_zone_id: "caferestroom" }).public_location_id, "");
  assert.equal(update({ location: "Кафе", position_unchanged: true }).public_location_id, "");
  assert.equal(update({ location: "Кафе", public_location_id: "unknown" }).public_location_id, "");
});

test("slow background provider does not hold the chat lease; changed snapshot prevents persistence", async () => {
  const story = { id:"story",world_id:"world",characters:[{id:"resident",name:"Анна",age:30}] };
  let row={world_id:"world",last_simulated_at:new Date(Date.now()-3*3600000).toISOString(),world_state:{}};
  let chatHeld=false, releaseProvider, startedProvider, writes=0, requests=0;
  const providerStarted=new Promise(resolve=>{startedProvider=resolve;});
  const providerGate=new Promise(resolve=>{releaseProvider=resolve;});
  const lock=async(key,task,{tryOnly=false}={})=>{
    if(key!=="123")return task();
    if(chatHeld){if(tryOnly)return;throw new Error("chat lease still held");}
    chatHeld=true;
    try{return await task();}finally{chatHeld=false;}
  };
  const system=createWorldLifeSystem({
    db:async(table,params,method="GET")=>{
      if(method!=="GET"){writes++;return [row];}
      if (table === "bot_world_accounts") return [{world_id:story.world_id}];
      if(table==="bot_chat_state")return [{chat_id:"123",active_story_id:story.id}];
      if(table==="bot_world_states")return [structuredClone(row)];
      return [];
    },
    withChatLock:lock,loadStoryForChat:async()=>story,loadWorldCharacters:async()=>story.characters,
    groq:{chat:{completions:{create:async()=>{
      requests++;
      startedProvider();
      await providerGate;
      return {choices:[{message:{content:JSON.stringify({events:[],per_character:{}})}}]};
    }}}},
    logger:{log(){},warn(){},error(){}}
  });
  const tick=system.tick();
  await providerStarted;
  try {
    assert.equal(chatHeld,false);
    await lock("123",async()=>{row={...row,world_state:{revision:1}};});
  } finally {releaseProvider();await tick;}
  assert.equal(requests,1);
  assert.equal(writes,0,"obsolete generation must not write even a checkpoint");
});

test("unchanged background snapshot commits after reacquiring the chat lease", async () => {
  const story={id:"story",world_id:"world",characters:[{id:"resident",name:"Анна",age:30}]};
  const initial=new Date(Date.now()-3*3600000).toISOString();
  let row={world_id:"world",last_simulated_at:initial,world_state:{learning_library_v1:{version:1,worldId:"world",entries:[]},city_social_likes:{version:1,ids:["0123456789abcdef0123456789abcdef"]}}};
  let chatHeld=false,checkpoints=0,providerSawLease=null;
  const system=createWorldLifeSystem({
    db:async(table,params,method="GET",body)=>{
      if (table === "bot_world_accounts") return [{world_id:story.world_id}];
      if(table==="bot_chat_state")return [{chat_id:"123",active_story_id:story.id}];
      if(table==="bot_world_states"){
        if(method==="PATCH"){assert.equal(chatHeld,true);row={...row,...body};checkpoints++;}
        return [structuredClone(row)];
      }
      return [];
    },
    withChatLock:async(key,task)=>{
      if(key!=="123")return task();
      assert.equal(chatHeld,false);
      chatHeld=true;try{return await task();}finally{chatHeld=false;}
    },
    loadStoryForChat:async()=>story,loadWorldCharacters:async()=>story.characters,
    groq:{chat:{completions:{create:async()=>{
      providerSawLease=chatHeld;
      return {choices:[{message:{content:JSON.stringify({events:[],per_character:{}})}}]};
    }}}},
    logger:{log(){},warn(){},error(){}}
  });
  await system.tick();
  assert.equal(providerSawLease,false);
  assert.equal(checkpoints,1);
  assert.deepEqual(row.world_state.learning_library_v1,{version:1,worldId:"world",entries:[]});
  assert.deepEqual(row.world_state.city_social_likes,{version:1,ids:["0123456789abcdef0123456789abcdef"]});
  assert.notEqual(row.last_simulated_at,initial);
});

test("provider calls stay outside the commit lease", async () => {
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../src/world-life.js",import.meta.url),"utf8");
  const detached=source.slice(source.indexOf("return async function generateAndCommit()"),source.indexOf("// Invoke the continuation only after"));
  const commit=detached.indexOf("// All provider calls and read-only preparation have finished.");
  assert.ok(commit>0);
  assert.ok((detached.slice(0,commit).match(/groq\.chat\.completions\.create\(/g)||[]).length>=1);
  assert.doesNotMatch(detached.slice(commit),/groq\.chat\.completions\.create\(/);
  assert.match(detached.slice(commit),/return tryBackgroundChatLock\(chatId,async\(\)=>\{/);
  assert.ok(detached.indexOf("snapshotStillCurrent()",commit)<detached.indexOf("const eventRows =",commit));
});

function publicWorldSchedulerFixture(t, { due = true, retry = false, paused = false, romance = false, learning = false, crowded = false, leaseMisses = [], storyless = false, changedScope = "", busy = false, emptyPositions = false, archivedOtherWorld = false, activeArchivedStory = false, morningRoom = false, publicRoom = false, seedGift = false, seedVacation = false, seedGiftPhoto = false, activeStory = false, manualSkip = false, firstProviderFailure = false, seedFriendInvite = false } = {}) {
  const minute = 60_000;
  const noon = Date.parse(seedFriendInvite?"2026-12-11T13:00:00Z":morningRoom?"2026-12-07T07:20:00Z":"2026-12-07T12:00:00Z");
  let time = noon;
  t.mock.method(Date, "now", () => time);
  t.mock.method(Math, "random", () => 0.5);
  const old = noon - (due ? 31 : 29) * minute;
  const initialCheckpoint = new Date(old).toISOString();
  const residents = [{ id: "alina", name: "Алина", age: 26 }];
  if (romance || learning || seedVacation || seedGiftPhoto || seedFriendInvite) residents.push({ id:"sofia", name:"София", age:28, initiative:8 });
  if (crowded) for (let i=0;i<64;i++) residents.push({
    id:"resident-"+i,name:"Житель "+i,age:30,citySchedule:{},
    personality:"Описание характера. ".repeat(120)
  });
  const story = { id: "story", world_id: "world", characters: residents };
  const events = [];
  const directMessages = [];
  let requestedWorldRoster = [];
  let requests = 0, prompt = "", providerPrompt = "";
  let row = {
    world_id: "world", last_simulated_at: initialCheckpoint, updated_at:initialCheckpoint,
    world_state: {
      ...(learning ? {learning_library_v1:appendLearningExample(readLearningLibrary(null,"world"),analyzeLearningExample(
        "— Давай немного поговорим. Если тебе удобно, встретимся в условном месте у старого маяка."
      ),"sofia").library} : {}),
      city_clock: { ...(manualSkip ? skipCityClock(createCityClock(noon,noon-12*60*minute),noon,12,0) : createCityClock(noon)), ...(paused ? { paused: true } : {}) },
      ...(manualSkip ? { city_clock_processed_revision: 0 } : {}),
      city_clock_checkpoint_ms: noon - (manualSkip ? 12*60+116 : due ? 124 : 116) * minute,
      ...(retry ? { simulation_retry_after: new Date(noon + 10 * minute).toISOString() } : {}),
      per_character: emptyPositions?{}:{
        alina: { public_location_id: publicRoom?"cafewindow":"cafe", public_location_at: new Date(noon).toISOString(), private_notes: "keep" },
        ...(morningRoom?{sofia:{private_zone_id:"homekitchen",private_zone_at:new Date(noon-5*minute).toISOString(),shared_home_morning:true}}:{}),
      },
    },
  };
  if(seedFriendInvite){
    const proposal={host_id:"sofia",guest_id:"alina",location_id:"gym",activity:"workout",
      starts_at:new Date(noon+4*60*minute).toISOString(),ends_at:new Date(noon+5*60*minute).toISOString()};
    const setup=advancePublicInvitations({proposals:[proposal],characters:residents,now:new Date(noon-31*minute)});
    assert.equal(setup.ledger.items[0]?.status,"pending");
    row.world_state.living_world_public_invitations=setup.ledger;
    row.world_state.public_group_plans=setup.plans;
  }
  if(seedGift){
    const at=noon-6*minute;
    const run=(world,action,payload,offset)=>applyCommercePhoneAction({world,worldId:"world",characters:residents,
      cityMs:at+offset,realMs:at+offset,confirmedLocationId:"cafe",request:{action,payload,revision:world.living_world_phone_revision??0}});
    const seeded={...row.world_state,per_character:{alina:{public_location_id:"cafe",public_location_at:new Date(at).toISOString()}}};
    const funded=run(seeded,"imba",{},0);
    const purchased=run(funded.world,"buy",{storeId:"online_auto",lines:[{sku:"car_compact",quantity:1}]},1);
    assert.ok(purchased.ok);
    const keys=run(purchased.world,"car_gift",{kind:"offer",assetId:purchased.world.living_world_city_inventory.assets[0].id,recipientId:"alina"},2);
    assert.ok(keys.ok);
    row.world_state=keys.world;
  }
  if(seedVacation){
    const at=noon-6*minute;
    const run=(world,action,payload,offset)=>applyCommercePhoneAction({world,worldId:"world",characters:residents,
      cityMs:at+offset,realMs:at+offset,confirmedLocationId:"mallshops",request:{action,payload,revision:world.living_world_phone_revision??0}});
    const seeded={...row.world_state,per_character:{...row.world_state.per_character,
      sofia:{private_zone_id:"homekitchen",private_zone_at:new Date(at).toISOString()}}};
    const bought=run(seeded,"buy",{storeId:"mallshops",lines:[{sku:"gift_coast_voucher",quantity:1}]},1);
    assert.ok(bought.ok);
    const offer=run(bought.world,"item",{kind:"offer_gift",itemId:bought.world.living_world_city_inventory.items[0].id,recipientId:"sofia"},2);
    assert.ok(offer.ok);
    row.world_state=offer.world;
  }
  if(seedGiftPhoto){
    for(let i=0;i<64;i++){
      const at=noon-4*60*minute+i;
      const sku=["gift_photo_album","notebook","gift_potted_plant","board_game","gift_tea_set","gift_silk_scarf"][i%6];
      const run=(world,action,payload,offset)=>applyCommercePhoneAction({world,worldId:"world",characters:residents,
        cityMs:at+offset,realMs:at+offset,confirmedLocationId:"mallshops",request:{action,payload,revision:world.living_world_phone_revision??0}});
      const bought=run({...row.world_state,living_world_phone_revision:i},"buy",{storeId:"mallshops",lines:[{sku,quantity:1}]},1);
      assert.ok(bought.ok,bought.reason);
      const offer=run(bought.world,"item",{kind:"offer_gift",itemId:bought.world.living_world_city_inventory.items[0].id,recipientId:"sofia"},2);
      assert.ok(offer.ok,offer.reason);
      const world=advancePlayerGifts({world:offer.world,worldId:"world",characters:residents,cityMs:at+minute+5,realMs:at+minute+5});
      assert.equal(world.living_world_city_inventory.gifts[0].status,"accepted");
      if(advanceGiftSocialPosts({world,worldId:"world",roster:residents,cityMs:noon,realMs:noon})!==world){
        row.world_state=world;break;
      }
    }
    assert.ok(row.world_state.living_world_city_inventory,"seed one opted-in editorial candidate");
  }
  const logErrors = [];
  let interactiveLeaseAttempts = 0, retryCount = 0;
  const system = createWorldLifeSystem({
    db: async (table, params, method = "GET", body) => {
      if (table === "bot_chat_state") return [{ chat_id: "123", active_story_id: activeArchivedStory?"archived-story":activeStory?"story":requests&&changedScope==="active"?"new-story":null }];
      if (table === "bot_world_accounts") {
        assert.equal(params.telegram_user_id,"eq.123");
        return [{world_id:requests&&changedScope==="owner"?"other-world":"world"}];
      }
      if (table === "character_relationships" && romance) return [
        { character_id:"sofia", target_character_id:"alina", sexual_attraction:97, history:"Приватная запись" },
        { character_id:"alina", target_character_id:"sofia", sexual_attraction:94 },
      ];
      if (table === "stories") {
        assert.equal(method,"GET"); // no synthetic or implicit story writes
        assert.equal(params.chat_id,"eq.123");
        const matching=archivedOtherWorld?[{id:"archived-story",world_id:"archive-world"}]:[];
        if(!storyless||requests&&changedScope==="archive")matching.unshift({id:story.id,world_id:"world"});
        if(params.world_id==="eq.world")return matching.filter(row=>row.world_id==="world").slice(0,1);
        return matching.slice(0,1);

      }
      if(table==="bot_character_private_messages"){
        if(method==="POST"){directMessages.push(...structuredClone(body));return body;}
        const filter=params.or??"";
        return structuredClone(directMessages.filter(m=>params.world_id==="eq."+m.world_id&&
          [m.sender_character_id,m.recipient_character_id].some(id=>filter.includes(".eq."+id))));
      }
      if (table === "bot_world_states") {
        if (method === "PATCH" && params.updated_at && params.updated_at !== "eq."+row.updated_at) return [];
        if (method === "PATCH") row = { ...row, ...structuredClone(body) };
        return [structuredClone(row)];
      }
      if (table === "bot_world_events") {
        if (method === "POST") { events.push(...body); return body; }
        return structuredClone(events);
      }
      return [];
    },
    withChatLock: async (key, task, options) => {
      if (key === "123") {
        assert.equal(options?.tryOnly, true);
        if (leaseMisses.includes(++interactiveLeaseAttempts)) return;
      }
      return task();
    },
    waitForBackgroundLeaseRetry: async () => { retryCount++; },
    loadStoryForChat: async (chatId,storyId) => {
      assert.equal(chatId,"123");
      if(activeArchivedStory&&storyId==="archived-story")return {...story,id:storyId,world_id:"archive-world"};
      assert.equal(storyless,false);return story;
    },
    loadWorldCharacters: async worldId => {requestedWorldRoster.push(worldId);return residents;},
    canSimulate: async()=>!busy,
    canExecutePublicMovement: async () => true,
    learningLibraryEnabled: learning,
    groq: { chat: { completions: { create: async ({messages}) => {
      requests++;
      if(firstProviderFailure&&requests===1)throw new Error("AI provider chain deadline exceeded");
      prompt = messages.map(message => message.content).join("\n");
      providerPrompt = limitProviderMessages(messages,12500,{systemBudgetChars:9500}).map(message=>message.content).join("\n");
      return { choices: [{ message: { content: JSON.stringify({
        events: storyless&&romance ? [
          { description: "София и Алина встретились в кафе и обменялись книгами.", status:"occurred", participant_ids: ["sofia","alina"], known_by: ["sofia","alina"], importance: 2 },
          { description: "София предложила зайти на выставку.", status:"proposed", participant_ids: ["sofia","alina"], known_by: ["sofia","alina"] },
          { description: "Визит Софии к Морю отменён.", status:"cancelled", participant_ids: ["sofia"], known_by: ["sofia"] },
          { description: "София, возможно, увидится на ярмарке.", participant_ids: ["sofia"], known_by: ["sofia"] },
        ] : [{ description: "Алина выбрала книгу для чтения.", ...(storyless?{status:"occurred"}:{}), participant_ids: ["alina"], known_by: ["alina"], importance: 2 }],
        ...(storyless&&romance ? {
          private_messages:[{sender_character_id:"sofia",recipient_character_id:"alina",message_text:"Если хочешь, в выходные покажу свою новую книгу."}],
        }:{}),
        per_character: morningRoom?{sofia:{private_zone_id:"homebedroom",location:"Дом",current_activity:"Лежит в спальне"}}:publicRoom?{alina:{public_location_id:"cafepatio",location:"Терраса",current_activity:"Собирается на террасу"}}:{},
      }) } }] };
    } } } },
    logger: { log() {}, warn() {}, error(...args) { logErrors.push(args); } },
  });
  return { system, initialCheckpoint, noon, residents, events, directMessages, requestedWorldRoster, logErrors,
    readRow: () => row, prompt: () => prompt, providerPrompt: () => providerPrompt, requestCount: () => requests, retryCount: () => retryCount, advance: minutes => { time += minutes * minute; } };
}

test("a narrative commit retains definitive actor route and rest records",async t=>{
  const f=publicWorldSchedulerFixture(t,{});
  const w=f.readRow().world_state;
  const at=new Date(f.noon).toISOString();
  const alina=w.per_character.alina;
  alina.living_world_last_public_position={locationId:"cafe",observedAt:at};
  alina.living_world_last_move_at=at;
  alina.living_world_historical_public_at=at;
  alina.living_world_home_egress={unitId:"flat-aaaaaaaaaaaa",entranceId:"residential",leftAt:at};
  w.per_character.roman={location:"Дома",living_world_home_rest:{unitId:"flat-bbbbbbbbbbbb",sinceCityMs:f.noon,at}};
  await f.system.tick();
  assert.equal(f.requestCount(),1);
  const p=f.readRow().world_state.per_character;
  assert.deepEqual(p.alina.living_world_last_public_position,alina.living_world_last_public_position);
  assert.equal(p.alina.living_world_last_move_at,at);
  assert.equal(p.alina.living_world_historical_public_at,at);
  assert.deepEqual(p.alina.living_world_home_egress,alina.living_world_home_egress);
  assert.deepEqual(p.roman.living_world_home_rest,w.per_character.roman.living_world_home_rest);
});

test("a due idle-world generation is not displaced by a ready routine departure", async t => {
  const f = publicWorldSchedulerFixture(t);
  const before = f.readRow();
  assert.equal(advanceLivePublicMovement({
    worldId: "world", world: before.world_state, roster: f.residents,
    realMs: f.noon, cityMs: f.noon, lastSimulatedAt: before.last_simulated_at,
  }).departures, 1, "the fixture must offer movement that would otherwise win the tick");
  await f.system.tick();
  assert.deepEqual(f.logErrors, []);
  assert.equal(f.requestCount(), 1);
  assert.notEqual(f.readRow().last_simulated_at, f.initialCheckpoint);
  assert.equal(f.events.length, 1);
  assert.equal(f.events[0].event_type, "offscreen");
  assert.equal(f.readRow().world_state.per_character.alina.private_notes, "keep");
});

test("an existing resident invitation receives its own tick before a due AI generation without starving it", async t => {
  const f = publicWorldSchedulerFixture(t,{seedFriendInvite:true});
  await f.system.tick();
  assert.equal(f.requestCount(),0);
  assert.equal(f.readRow().world_state.living_world_public_invitations.items[0].status,"accepted");
  assert.equal(f.readRow().world_state.public_group_plans.length,1);
  assert.equal(f.readRow().world_state.sofia_friendship_outcomes,undefined);
  assert.equal(f.readRow().last_simulated_at,f.initialCheckpoint);
  f.advance(5);
  await f.system.tick();
  assert.equal(f.requestCount(),1);
  assert.notEqual(f.readRow().last_simulated_at,f.initialCheckpoint);
  assert.deepEqual(f.logErrors,[]);
});

test("a due idle-world generation waits for arrival, then persists without another departure", async t => {
  const f = publicWorldSchedulerFixture(t, { due: false });
  await f.system.tick(); // Depart with four virtual minutes left before generation is due.
  assert.equal(f.requestCount(), 0);
  assert.equal(f.readRow().world_state.living_world_execution.departures, 1);
  f.advance(1);
  await f.system.tick(); // Four city minutes elapsed: due, but not yet arrived.
  assert.equal(f.requestCount(), 0);
  assert.equal(f.readRow().last_simulated_at, f.initialCheckpoint);
  f.advance(1);
  await f.system.tick();
  assert.equal(f.readRow().world_state.living_world_execution.arrivals, 1);
  assert.equal(f.readRow().world_state.per_character.alina.public_location_id, "center");
  assert.equal(f.readRow().last_simulated_at, f.initialCheckpoint);
  f.advance(5);
  await f.system.tick();
  assert.deepEqual(f.logErrors, []);
  assert.equal(f.requestCount(), 1);
  assert.equal(f.readRow().world_state.living_world_execution.departures, 1);
  assert.equal(f.readRow().world_state.living_world_execution.cancellations, 0);
  assert.equal(f.readRow().world_state.per_character.alina.public_location_id, "center");
  assert.notEqual(f.readRow().last_simulated_at, f.initialCheckpoint);
});

test("provider retry backoff leaves routine movement running in an idle world", async t => {
  const f = publicWorldSchedulerFixture(t, { retry: true });
  await f.system.tick();
  assert.deepEqual(f.logErrors, []);
  assert.equal(f.requestCount(), 0);
  assert.equal(f.readRow().world_state.living_world_execution.departures, 1);
  assert.equal(f.readRow().last_simulated_at, f.initialCheckpoint);
});

test("at ×12 an acknowledged manual jump cannot keep postponing narrative behind public work", async t => {
  const f=publicWorldSchedulerFixture(t,{manualSkip:true,seedFriendInvite:true});
  const w=f.readRow().world_state;
  w.city_clock.rate=12;
  w.city_clock.realAnchorMs=f.noon-10*60_000;
  w.city_clock_operational_revision=w.city_clock.revision;
  // A pending invitation has public work eligible before narrative.
  assert.equal(w.living_world_public_invitations.items[0].status,"pending");
  assert.equal(cityClockNarrativePending(w),true);
  await f.system.tick();
  assert.deepEqual(f.logErrors,[]);
  assert.equal(f.requestCount(),1);
  assert.equal(f.readRow().world_state.city_clock_processed_revision,1);
  assert.equal(f.events.length,1);
  assert.ok(Object.hasOwn(f.readRow().world_state.living_world_resident_needs,"alina"));
});

test("large City retries an old replay backlog with a compact factual prompt, once during old backoff",async t=>{
  const f=publicWorldSchedulerFixture(t,{manualSkip:true,seedFriendInvite:true,crowded:true,retry:true,storyless:true});
  const w=f.readRow().world_state;
  w.city_clock.rate=12;
  w.city_clock.realAnchorMs=f.noon-10*60_000;
  w.city_clock_operational_revision=1;
  w.city_clock_checkpoint_ms=f.noon-7*86400_000;
  await f.system.tick();
  assert.equal(f.requestCount(),1);
  assert.match(f.prompt(),/Ответ только короткий JSON/);
  assert.ok(f.prompt().length<6000);
  assert.doesNotMatch(f.prompt(),/Житель 64/);
  assert.equal(f.readRow().world_state.city_clock_processed_revision,1);
  assert.equal(f.events.length,1);
  assert.equal(f.readRow().world_state.per_character.alina.public_location_id,"cafe");
  assert.deepEqual(f.logErrors,[]);
});

test("a failed compact City cycle respects its own persisted retry window",async t=>{
  const f=publicWorldSchedulerFixture(t,{manualSkip:true,seedFriendInvite:true,crowded:true,retry:true,firstProviderFailure:true});
  const w=f.readRow().world_state;
  w.city_clock.rate=12;
  w.city_clock.realAnchorMs=f.noon-10*60_000;
  w.city_clock_operational_revision=1;
  w.city_clock_checkpoint_ms=f.noon-7*86400_000;
  await f.system.tick();
  assert.equal(f.requestCount(),1);
  assert.equal(f.readRow().world_state.simulation_retry_profile,"compact-v1");
  assert.equal(f.readRow().world_state.city_clock_processed_revision,0);
  f.advance(1);
  await f.system.tick();
  assert.equal(f.requestCount(),1);
  assert.equal(f.events.length,0);
});

test("a legacy forward skip keeps its narrative checkpoint but allows actual departures and arrivals", async t => {
  const f = publicWorldSchedulerFixture(t, { manualSkip: true, firstProviderFailure: true });
  const original = f.readRow().world_state;
  delete original.city_clock.skippedFromCityMs; // Existing saves do not have the new explicit interval.
  await f.system.tick();
  let world = f.readRow().world_state;
  assert.equal(f.requestCount(), 1);
  assert.equal(world.simulation_failure_count, 1);
  assert.equal(cityClockPending(world), true);
  assert.equal(world.living_world_execution, undefined, "must not silently skip the first provider attempt");
  await f.system.tick();
  world = f.readRow().world_state;
  assert.equal(cityClockPending(world), false);
  assert.equal(cityClockNarrativePending(world), true);
  assert.equal(world.city_clock_operational_revision, 1);
  assert.equal(world.city_clock_processed_revision, 0);
  assert.equal(world.city_clock_checkpoint_ms, original.city_clock_checkpoint_ms);
  assert.equal(f.readRow().last_simulated_at, f.initialCheckpoint);
  assert.equal(world.living_world_execution.departures, 1);
  assert.equal(world.living_world_execution.arrivals, 0);
  assert.deepEqual(f.events, []);
  assert.deepEqual(f.directMessages, []);
  assert.equal(cityClockPending({...world,city_clock:{...world.city_clock,revision:2}}),true);
  f.advance(2);
  await f.system.tick();
  world = f.readRow().world_state;
  assert.equal(world.living_world_execution.arrivals, 1);
  assert.equal(world.per_character.alina.public_location_id, "center");
  assert.equal(world.per_character.alina.private_notes, "keep");
  assert.equal(f.requestCount(), 1, "routine and arrival do not require a provider");
  f.advance(29);
  await f.system.tick();
  world = f.readRow().world_state;
  assert.equal(f.requestCount(), 2);
  assert.equal(cityClockNarrativePending(world), false);
  assert.equal(world.city_clock_processed_revision, 1);
  assert.equal(world.living_world_execution.arrivals, 1);
  assert.equal(f.events.length, 1, "only the successful AI cycle creates its event");
});

test("backoff cannot operationally advance a paused manual skip", async t => {
  const f = publicWorldSchedulerFixture(t, {manualSkip:true, retry:true, paused:true});
  await f.system.tick();
  const world = f.readRow().world_state;
  assert.equal(f.requestCount(),0);
  assert.equal(cityClockPending(world),true);
  assert.equal(world.city_clock_operational_revision,undefined);
  assert.equal(world.living_world_execution,undefined);
});

test("a paused world remains frozen even when an idle generation would be due", async t => {
  const f = publicWorldSchedulerFixture(t, { paused: true });
  await f.system.tick();
  assert.deepEqual(f.logErrors, []);
  assert.equal(f.requestCount(), 0);
  assert.equal(f.readRow().world_state.living_world_execution, undefined);
  assert.equal(f.readRow().last_simulated_at, f.initialCheckpoint);
});


test("the idle-world provider sees Sofia’s optional initiative without private scores or a fabricated encounter",async t=>{
  const f = publicWorldSchedulerFixture(t,{romance:true});
  await f.system.tick();
  assert.deepEqual(f.logErrors,[]);
  assert.equal(f.requestCount(),1);
  assert.match(f.prompt(),/ЛИЧНАЯ СЮЖЕТНАЯ ВОЗМОЖНОСТЬ СОФИИ[^\n]*"initiator_id":"sofia","other_id":"alina"/);
  assert.match(f.prompt(),/Другой персонаж может отказаться/);
  assert.doesNotMatch(f.prompt(),/Приватная запись|sexual_attraction":97/);
  assert.equal(f.readRow().world_state.sofia_private_encounters,undefined);
});


test("the actual idle-world cycle includes fixed learning cues for Sofia without sharing or writing the example", async t => {
  const f=publicWorldSchedulerFixture(t,{learning:true});
  await f.system.tick();
  assert.deepEqual(f.logErrors,[]);
  assert.equal(f.requestCount(),1);
  assert.match(f.prompt(),/ОРИЕНТИРЫ ТОЛЬКО ДЛЯ СОФИИ[^\n]*персонаж иногда сам предлагает следующий шаг/);
  assert.doesNotMatch(f.prompt(),/старого маяка|ОРИЕНТИР ПО СТРУКТУРЕ/);
  assert.doesNotMatch(JSON.stringify(f.events),/маяка/);
  assert.equal(f.readRow().world_state.learning_library_v1.entries.length,1);
});


test("brief interactive lease collisions do not starve a complete City cycle", async t => {
  const f = publicWorldSchedulerFixture(t, { leaseMisses: [1, 3] });
  await f.system.tick();
  assert.equal(f.retryCount(), 2);
  assert.equal(f.requestCount(), 1);
  assert.equal(f.events.length, 1);
  assert.notEqual(f.readRow().last_simulated_at, f.initialCheckpoint);
  assert.deepEqual(f.logErrors, []);
});

test("persistent contention still leaves the City cycle non-blocking", async t => {
  const f = publicWorldSchedulerFixture(t, { leaseMisses: [1, 2, 3] });
  await f.system.tick();
  assert.equal(f.retryCount(), 2);
  assert.equal(f.requestCount(), 0);
  assert.equal(f.readRow().last_simulated_at, f.initialCheckpoint);
  assert.deepEqual(f.logErrors, []);
});


test("Sofia's initiative, private scene form and latest time survive real provider clipping with a crowded City", async t => {
  const f = publicWorldSchedulerFixture(t,{romance:true,learning:true,crowded:true});
  await f.system.tick();
  assert.ok(f.prompt().length>12500);
  assert.match(f.providerPrompt(),/частная встреча не публична: передай её как sofia_private_scene/i);
  assert.match(f.providerPrompt(),/ЗА КАДРОМ:.*2026-12-07T12:00:00/);
  assert.match(f.providerPrompt(),/ЛИЧНАЯ СЮЖЕТНАЯ ВОЗМОЖНОСТЬ СОФИИ[^\n]*"initiator_id":"sofia","other_id":"alina"/);
  assert.match(f.providerPrompt(),/Другой персонаж может отказаться/);
  assert.doesNotMatch(f.providerPrompt(),/Приватная запись|старого маяка/);
});


test("after a story reset the registered City dispatches and records an actual resident arrival", async t => {
  const f = publicWorldSchedulerFixture(t,{storyless:true,due:false});
  await f.system.tick();
  assert.equal(f.requestCount(),0);
  assert.equal(f.readRow().world_state.living_world_execution.departures,1);
  assert.equal(f.readRow().world_state.living_world_execution.arrivals,0);
  f.advance(2);
  await f.system.tick();
  assert.equal(f.readRow().world_state.living_world_execution.arrivals,1);
  assert.equal(f.readRow().world_state.per_character.alina.public_location_id,"center");
  assert.ok(f.requestedWorldRoster.length&&f.requestedWorldRoster.every(id=>id==="world"));
  assert.deepEqual(f.logErrors,[]);
});

test("City commits generated Sofia events without a story and preserves the private audience", async t => {
  const f = publicWorldSchedulerFixture(t,{storyless:true,romance:true});
  await f.system.tick();
  assert.deepEqual(f.logErrors,[]);
  assert.equal(f.requestCount(),1);
  assert.match(f.prompt(),/Город без активной или архивной истории/);
  assert.equal(f.events.length,1);
  const event=f.events[0];
  assert.equal(event.world_id,"world");
  assert.equal(event.source_story_id,null);
  assert.deepEqual(event.participant_ids,["sofia","alina"]);
  assert.deepEqual(event.known_by,["sofia","alina"]);
  assert.match(event.event_key,/^worldlife:world:idle:.+:event:0$/);
  assert.equal(f.directMessages.length,1);
  assert.equal(f.directMessages[0].source_story_id,null);
  assert.equal(f.directMessages[0].world_id,"world");
  assert.equal(f.readRow().world_state.pending_incoming_call,undefined);
  const own=await f.system.getCharacterContext("world","sofia","книгами");
  const outsider=await f.system.getCharacterContext("world","roman","книгами");
  assert.match(own,/София и Алина встретились в кафе и обменялись книгами/);
  assert.match(own,/ТВОЯ ЛИЧНАЯ ПЕРЕПИСКА[^]*Если хочешь, в выходные покажу свою новую книгу/);
  assert.doesNotMatch(own,/выставку|Морю отменён|ярмарке|\[история:|Сообщи Максу/);
  assert.doesNotMatch(outsider,/обменялись книгами|Если хочешь/);
});

for (const changedScope of ["active","archive","owner"]) {
  test("a detached storyless run is discarded when " + changedScope + " changes", async t => {
    const f=publicWorldSchedulerFixture(t,{storyless:true,romance:true,changedScope});
    await f.system.tick();
    assert.equal(f.requestCount(),1);
    assert.deepEqual(f.events,[]);
    assert.deepEqual(f.directMessages,[]);
    assert.equal(f.readRow().last_simulated_at,f.initialCheckpoint);
    assert.deepEqual(f.logErrors,[]);
  });
}

test("storyless City still respects clock pause and the interactive focus gate", async t => {
  for (const blocked of [{paused:true},{busy:true}]) {
    const f=publicWorldSchedulerFixture(t,{storyless:true,...blocked});
    await f.system.tick();
    assert.equal(f.requestCount(),0);
    assert.equal(f.readRow().world_state.living_world_execution,undefined);
    assert.equal(f.readRow().last_simulated_at,f.initialCheckpoint);
  }
});

test("an empty post-reset City initializes public origins without counting them as visits", async t => {
  const f=publicWorldSchedulerFixture(t,{storyless:true,emptyPositions:true,romance:true});
  await f.system.tick();
  const state=f.readRow().world_state;
  assert.equal(f.requestCount(),0,"bootstrapping does not depend on a provider");
  assert.notEqual(state.per_character.sofia?.public_location_id,undefined);
  assert.ok(state.living_world_resident_origins.entries.some(entry=>entry.actorId==="sofia"&&entry.source==="author_initialization"));
  assert.equal(state.living_world_execution,undefined);
  assert.equal(f.readRow().last_simulated_at,f.initialCheckpoint);
  assert.deepEqual(f.events,[]);
  await f.system.tick();
  assert.equal(f.requestCount(),1,"a due storyless background cycle can progress on the next tick");
  assert.equal(f.readRow().world_state.living_world_resident_origins.initializedAt,state.living_world_resident_origins.initializedAt);
  assert.equal(f.events[0].source_story_id,null);
  assert.deepEqual(f.logErrors,[]);
});

test("an archive for the same Telegram account is not a story source for the fresh City", async t => {
  const f=publicWorldSchedulerFixture(t,{storyless:true,romance:true,archivedOtherWorld:true});
  await f.system.tick();
  assert.equal(f.requestCount(),1);
  assert.equal(f.events.length,1);
  assert.equal(f.events[0].world_id,"world");
  assert.equal(f.events[0].source_story_id,null);
  assert.ok(f.requestedWorldRoster.every(id=>id==="world"));
  assert.deepEqual(f.logErrors,[]);
});

test("an active archive cannot become the autonomous background of the fresh City", async t => {
  const f=publicWorldSchedulerFixture(t,{storyless:true,archivedOtherWorld:true,activeArchivedStory:true});
  await f.system.tick();
  assert.equal(f.requestCount(),0);
  assert.deepEqual(f.events,[]);
  assert.equal(f.readRow().last_simulated_at,f.initialCheckpoint);
  assert.deepEqual(f.logErrors,[]);
});

test("an ordinary morning checkpoint keeps Sofia's arrived room and does not invent a bedroom visit", async t => {
  const f=publicWorldSchedulerFixture(t,{romance:true,morningRoom:true});
  const arrivedAt=f.readRow().world_state.per_character.sofia.private_zone_at;
  await f.system.tick();
  assert.equal(f.requestCount(),1);
  const position=f.readRow().world_state.per_character.sofia;
  assert.equal(position.private_zone_id,"homekitchen");
  assert.equal(position.private_zone_at,arrivedAt);
  assert.equal(position.location,"Кухня");
  assert.notEqual(position.current_activity,"Лежит в спальне");
  assert.equal(position.public_location_id,null);
  assert.deepEqual(f.logErrors,[]);
});

test("an ordinary public checkpoint keeps the arrived café room before a real next trip", async t => {
  const prior=process.env.LIVING_WORLD_EXPANDED_ZONES_ENABLED;
  process.env.LIVING_WORLD_EXPANDED_ZONES_ENABLED="true";
  try{
    const f=publicWorldSchedulerFixture(t,{publicRoom:true});
    const arrivedAt=f.readRow().world_state.per_character.alina.public_location_at;
    await f.system.tick();
    assert.equal(f.requestCount(),1);
    const position=f.readRow().world_state.per_character.alina;
    assert.equal(position.public_location_id,"cafewindow");
    assert.equal(position.public_location_at,arrivedAt);
    assert.equal(position.location,"Столики у окна");
    assert.equal(position.public_movement,null);
    assert.deepEqual(f.logErrors,[]);
  }finally{
    if(prior===undefined)delete process.env.LIVING_WORLD_EXPANDED_ZONES_ENABLED;
    else process.env.LIVING_WORLD_EXPANDED_ZONES_ENABLED=prior;
  }
});

test("an idle city accepts a pending car gift even when a completed story exists",async t=>{
 const old=process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;
 t.after(()=>{if(old===undefined)delete process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;else process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED=old;});
 process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED="true";
 const f=publicWorldSchedulerFixture(t,{due:false,seedGift:true});
 assert.equal(f.readRow().world_state.living_world_city_inventory.assetGifts[0].status,"pending");
 await f.system.tick();
 const inventory=f.readRow().world_state.living_world_city_inventory;
 assert.deepEqual(f.logErrors,[]);
 assert.equal(f.requestCount(),0);
 assert.equal(inventory.assetGifts[0].status,"accepted");
 assert.equal(inventory.assets[0].ownerId,"alina");
});

test("a due narrative cannot block delivery of an already offered gift",async t=>{
 const old=process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;
 t.after(()=>{if(old===undefined)delete process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;else process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED=old;});
 process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED="true";
 const f=publicWorldSchedulerFixture(t,{due:true,seedGift:true});
 assert.equal(f.readRow().world_state.living_world_city_inventory.assetGifts[0].status,"pending");
 await f.system.tick();
 const inventory=f.readRow().world_state.living_world_city_inventory;
 assert.deepEqual(f.logErrors,[]);
 assert.equal(f.requestCount(),0);
 assert.equal(inventory.assetGifts[0].status,"accepted");
 assert.equal(inventory.assets[0].ownerId,"alina");
});

test("an idle city with a completed story advances vacation without a provider turn, and scopes the real return to Sofia",async t=>{
 const old=process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;
 t.after(()=>{if(old===undefined)delete process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;else process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED=old;});
 process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED="true";
 const f=publicWorldSchedulerFixture(t,{due:true,seedVacation:true});
 await f.system.tick();
 const at=()=>f.readRow().world_state;
 assert.equal(at().living_world_vacations.records[0].status,"accepted");
 f.advance(1);
 await f.system.tick();
 const trip=at().living_world_vacations.records[0];
 assert.equal(trip.status,"away");
 assert.equal(trip.dueCityAt-trip.departCityAt,24*60*60*1000);
 assert.equal(at().per_character.sofia.private_zone_id,null);
 f.advance(360);
 await f.system.tick();
 assert.equal(at().living_world_vacations.records[0].status,"returned");
 assert.equal(at().per_character.sofia.private_zone_id,"homeliving");
 assert.deepEqual(f.logErrors,[]);
 assert.equal(f.requestCount(),0);
 assert.equal(f.events.length,0);
 assert.equal(f.directMessages.length,0);
 const memory=await f.system.getCharacterContext("world","sofia","Как отдохнула?",f.residents.find(p=>p.id==="sofia"));
 assert.match(memory,/ТВОЙ ПОДТВЕРЖДЁННЫЙ ОТДЫХ/);
 const other=await f.system.getCharacterContext("world","alina","Что делала?",f.residents[0]);
 assert.doesNotMatch(other,/ТВОЙ ПОДТВЕРЖДЁННЫЙ ОТДЫХ/);
});

test("an active story does not move or accept vacation gifts",async t=>{
 const old=process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;
 t.after(()=>{if(old===undefined)delete process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;else process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED=old;});
 process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED="true";
 const f=publicWorldSchedulerFixture(t,{due:false,seedVacation:true,activeStory:true});
 await f.system.tick();
 assert.equal(f.readRow().world_state.living_world_vacations,undefined);
 assert.equal(f.readRow().world_state.living_world_city_inventory.gifts[0].status,"pending");
 assert.deepEqual(f.logErrors,[]);
});


test("idle world commits gift photo once even with provider generation due",async t=>{
 const old=process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;
 t.after(()=>{if(old===undefined)delete process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED;else process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED=old;});
 process.env.LIVING_WORLD_COMMERCE_PHONE_ENABLED="true";
 const f=publicWorldSchedulerFixture(t,{due:true,seedGiftPhoto:true});
 assert.equal(f.readRow().world_state.city_social_gift_posts,undefined);
 await f.system.tick();
 const committed=f.readRow().world_state.city_social_gift_posts;
 assert.ok(committed?.posts[0]?.sku);
 assert.equal(f.requestCount(),0);
 await f.system.tick();
 assert.deepEqual(f.readRow().world_state.city_social_gift_posts,committed);
 assert.equal(f.requestCount(),1);
 assert.deepEqual(f.logErrors,[]);
});

test("malformed optional simulator items cannot poison integer relationship writes",()=>{
 const change={character_id:"s",target_character_id:"a",trust:1};
 const result=normalizeWorldSimulation({events:[{description:"Поговорили",participant_ids:["s","a"]}],
  private_messages:[null,{sender_character_id:"s",recipient_character_id:"a",message_text:"Передай привет."}],
  relationship_changes:[null,[],{...change,trust:1.5},{...change,affection:true},change]},
  [{id:"s",name:"София",age:28},{id:"a",name:"Анна",age:25}],1,[{participant_ids:"malformed"}]);
 assert.equal(result.private_messages.length,1);
 assert.equal(result.relationship_changes.length,1);
 assert.equal(result.relationship_changes[0].trust,1);
});
