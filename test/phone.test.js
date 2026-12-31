import test from "node:test";
import assert from "node:assert/strict";
import { buildSofiaPhoneTurnRegister, keepSofiaPhoneEmotionalRegister, createPhoneSystem, buildSofiaPhoneDynamicContext, getPhoneRequestedSpeechStyle, buildPhoneRequestedSpeechStyleContext, buildPhoneAdultContext, extractPhoneWorldContext, buildPhoneRelationshipContext, containsForbiddenFamilyRole, containsForbiddenPhoneFormat, choosePhoneReplyAfterVerification, formatPhoneHistory, formatPhoneStoryJournal, buildPhoneReplyInstruction, isPhoneReplyRepetition, hasPhoneLanguageArtifacts } from "../src/phone.js";
import { buildConversationContinuityRules, buildFollowUpContinuityContext, buildStoryFollowUpContext } from "../src/conversation-continuity.js";
import { buildRelationshipSettingsContext, getDefaultRelationshipContext } from "../src/relationship-defaults.js";
import { confirmedSofiaPhoneReply, sofiaPhoneOpenings, spontaneousSofiaPhoneReply } from "../src/sofia-private-encounters.js";
import { profanityDictionary } from "../src/profanity.js";
import { limitProviderMessages } from "../src/story-context.js";

function makeHarness({
  characters = [{ id: "char-1", name: "Алина", age: 24 }],
  calls = [],
  story = { id: "story-1", title: "Тест", scene: "Кафе" },
  providerFails = false,
  providerDelayMs = 0,
  providerReplies = null,
  verifyReply = text=>text,
  orderCallMessages = false,
  storyMessages = [],
  getRelationshipSettingsContext = async () => "",
  getLearningContext,
  confirmSharedHomePresence,
  getCallCityClock,
  getPhoneLocation,
  getConfirmedEncounterReply,
  getSavedStoryEvidence,
  getSpontaneousEncounterReply,
  resolveEncounterCharacter,
  failOpeningWrite = false,
  getSofiaMode = async () => "mistress_slave",
  sharedTables = null,
  onCallCompleted,
  chatId = 123,
  normalizeChatId = (value) => String(value),
  withChatLock = null,
} = {}) {
  const tables = sharedTables || {
    calls: calls.map((row) => ({ ...row })),
    call_messages: [],
    messages: storyMessages.map((row) => ({ ...row })),
  };
  let nextId = 1 + Math.max(0, ...Object.values(tables).flat().map(row => Number(/^generated-(\d+)$/u.exec(row.id)?.[1]) || 0));
  const replies = [];
  const sentMessages = [];
  const editedReplyMarkup = [];
  const requests = [];
  let nextMessageId = 100;
  let generationIndex = 0;
  let lastProviderReply = "Привет, я тебя слышу.";

  async function db(table, params = {}, method = "GET", body = null) {
    const rows = tables[table] || (tables[table] = []);
    const normalizedParams = { ...params };
    if (typeof normalizedParams.chat_id === "string" && normalizedParams.chat_id.startsWith("eq.")) {
      normalizedParams.chat_id = "eq." + normalizeChatId(normalizedParams.chat_id.slice(3));
    }

    if (method === "POST") {
      if (failOpeningWrite && table === "call_messages") {
        failOpeningWrite = false;
        throw new Error("opening write interrupted");
      }
      const items = Array.isArray(body) ? body : [body];
      const inserted = items.map((item) => ({
        ...item,
        ...(item?.chat_id !== undefined ? { chat_id: normalizeChatId(item.chat_id) } : {}),
        id: item.id ?? `generated-${nextId++}`,
        started_at: item.started_at ?? new Date().toISOString(),
      }));
      rows.push(...inserted);
      return inserted;
    }

    if (method === "PATCH") {
      const updated = rows.filter((row) =>
        Object.entries(normalizedParams).every(([key, value]) => {
          if (["select", "order", "limit"].includes(key)) return true;
          return String(row[key]) === String(value).replace(/^eq\./, "");
        })
      );
      for (const row of updated) Object.assign(row, body);
      return updated;
    }

    let result = rows.filter((row) =>
      Object.entries(normalizedParams).every(([key, value]) => {
        if (["select", "order", "limit"].includes(key)) return true;
        if (key === "id" && String(value).startsWith("neq.")) return String(row.id) !== String(value).slice(4);
        if (key === "context" && String(value).startsWith("like.*")) return String(row.context || "").includes(String(value).slice(6, -1));
        if (key === "or" && params.select === "id,call_messages!inner(id)") {
          const field = row.call_type === "incoming" ? "caller_id" : "receiver_id";
          return !!row[field] && String(value).includes("call_type.eq." + row.call_type + "," + field + ".eq." + row[field] + ")");
        }
        if (key === "call_messages.speaker_type" || key === "call_messages.character_id") {
          const field = key.split(".")[1];
          return tables.call_messages.some(turn => turn.call_id === row.id && String(turn[field]) === String(value).slice(3));
        }
        if (key === "call_messages.limit") return true;
        if (key==="status"&&String(value).startsWith("in.(")) {
          return String(value).slice(4,-1).split(",").includes(row.status);
        }
        if (key === "started_at" && String(value).startsWith("gte.")) {
          return new Date(row.started_at) >= new Date(String(value).slice(4));
        }
        return String(row[key]) === String(value).replace(/^eq\./, "");
      })
    );

    if (orderCallMessages && table === "call_messages" && params.order?.startsWith("created_at.desc")) result.reverse();
    if (params.limit) result = result.slice(0, Number(params.limit));
    return result;
  }

  const bot = {
    api: {
      sendMessage: async (...args) => sentMessages.push(args),
      editMessageReplyMarkup: async (...args) => editedReplyMarkup.push({
        chatId: args[0],
        messageId: args[1],
        options: args[2],
      }),
    },
  };
  const groq = {
    chat: {
      completions: {
        create: async (request) => {
          requests.push(request);
          if (providerDelayMs) {
            await new Promise((resolve) => setTimeout(resolve, providerDelayMs));
          }
          if (providerFails) throw new Error("provider unavailable");
          if (providerReplies && request.model === "qwen/qwen3.8-27b") {
            lastProviderReply = providerReplies[Math.min(generationIndex++, providerReplies.length - 1)];
          }
          return {
            choices: [{ message: { content: request.model==="openai/gpt-oss-20b"?verifyReply(lastProviderReply):lastProviderReply } }],
          };
        },
      },
    },
  };
  const getCharacter = async (id) =>
    characters.find((character) => String(character.id) === String(id)) || null;
  const getActiveStory = () => story;
  const getStory = async (id) => (story && String(story.id) === String(id) ? story : null);
  const phone = createPhoneSystem({
    bot,
    db,
    groq,
    getCharacter,
    getActiveStory,
    getStory,
    getRelationshipSettingsContext,
    getLearningContext,
    confirmSharedHomePresence,
    getCallCityClock,
    getPhoneLocation,
    getConfirmedEncounterReply,
    getSavedStoryEvidence,
    getSpontaneousEncounterReply,
    resolveEncounterCharacter,
    getSofiaMode,
    onCallCompleted,
    withChatLock,
    resolveChatScope: normalizeChatId,
  });
  const ctx = {
    chat: { id: chatId },
    replies,
    reply: async (message, options) => {
      const sent = { message, options, message_id: nextMessageId++ };
      replies.push(sent);
      return sent;
    },
    replyWithPhoto: async (photo, options) => {
      const sent = { photo, options, message_id: nextMessageId++ };
      replies.push(sent);
      return sent;
    },
    editMessageReplyMarkup: async (chatId, messageId, options) => {
      editedReplyMarkup.push({ chatId, messageId, options });
    },
    answerCallbackQuery: async (options) => replies.push({ callback: options }),
    editMessageText: async (message) => replies.push({ edited: message }),
  };

  return { phone, tables, ctx, replies, sentMessages, editedReplyMarkup, requests };
}

test("restores and accepts an incoming call after process restart", async () => {
  const call = {
    id: "call-1",
    chat_id: 123,
    story_id: "story-1",
    caller_id: "char-1",
    receiver_id: null,
    call_type: "incoming",
    status: "ringing",
    started_at: new Date().toISOString(),
  };
  const { phone, tables, ctx } = makeHarness({ calls: [call] });

  await phone.acceptIncomingCall(ctx, "call-1");

  assert.equal(tables.calls[0].status, "active");
  assert.equal(tables.call_messages.length, 1);
  assert.equal(tables.calls[0].continuity_pending_messages, 1, "incoming call greeting must be included in continuity");
  assert.match(ctx.replies.map((item) => item.message || "").join(" "), /Алина/);
  const controlMessage = ctx.replies.find((item) => item.options?.reply_markup?.inline_keyboard);
  assert.ok(controlMessage, "accepted call should show persistent controls");
  const callbacks = controlMessage.options.reply_markup.inline_keyboard.flat().map((button) => button.callback_data);
  assert.ok(callbacks.includes("phone_hangup"));
  assert.ok(callbacks.includes("phone_invite_menu"));
  assert.ok(callbacks.includes("phone_story_choose_additional"));
});

test("does not accept a second incoming call when another shared-world call is active", async () => {
  const activeCall = {
    id: "call-active",
    chat_id: 123,
    story_id: "story-1",
    caller_id: null,
    receiver_id: "char-1",
    call_type: "outgoing",
    status: "active",
    started_at: new Date().toISOString(),
  };
  const ringingCall = {
    id: "call-ringing",
    chat_id: 123,
    story_id: "story-1",
    caller_id: "char-1",
    receiver_id: null,
    call_type: "incoming",
    status: "ringing",
    started_at: new Date().toISOString(),
  };
  const { phone, tables, ctx, replies } = makeHarness({ calls: [activeCall, ringingCall] });

  await phone.acceptIncomingCall(ctx, "call-ringing");

  assert.equal(tables.calls.find((call) => call.id === "call-active").status, "active");
  assert.equal(tables.calls.find((call) => call.id === "call-ringing").status, "ringing");
  assert.equal(tables.call_messages.length, 0);
  assert.ok(replies.some((item) => item.callback?.text === "У тебя уже идёт другой звонок."));
});

test("restores and declines a ringing call after process restart", async () => {
  const call = {
    id: "call-2",
    chat_id: 123,
    story_id: "story-1",
    caller_id: "char-1",
    receiver_id: null,
    call_type: "incoming",
    status: "ringing",
    started_at: new Date().toISOString(),
  };
  const { phone, tables, ctx } = makeHarness({ calls: [call] });

  await phone.declineIncomingCall(ctx, "call-2");

  assert.equal(tables.calls[0].status, "declined");
  assert.ok(tables.calls[0].ended_at);
});

test("Mini App phone turn recalls a matching private encounter without an active story", async () => {
  const call = { id: "call-recall", chat_id: 123, receiver_id: "char-1",
    call_type: "outgoing", status: "active", started_at: new Date().toISOString() };
  const encounter = { sofiaId: "char-1", zoneId: "gymshower", participants: [{ id: "roman", name: "Роман" }],
    details: ["После тренировки София и Роман остались вдвоём в душевой и скрыли встречу от Макса."] };
  const { phone, tables, ctx, replies } = makeHarness({
    calls: [call], story: null, characters: [{ id: "char-1", name: "София", age: 27 }], providerFails: true, orderCallMessages: true,
    getConfirmedEncounterReply: (character, chatId, query, previousTurns) => {
      assert.equal(chatId, 123);
      return confirmedSofiaPhoneReply([encounter], character.id, query, previousTurns);
    },
  });
  const question = "София, что было между тобой и Романом в душевой? Видели, как вы вдвоём заходите туда";
  assert.equal(await phone.runMiniMessage(ctx, call.id, question, null), true);
  assert.deepEqual(tables.call_messages.map(row => row.speaker_type), ["user", "character"]);
  assert.match(tables.call_messages[1].content, /в душевой фитнес-клуба.*Роман/);
  const followUp = "Что вы там делали?";
  const send = async text => {
    assert.equal(await phone.runMiniMessage(ctx, call.id, text, tables.call_messages.at(-1).id), true);
    return tables.call_messages.at(-1).content;
  };
  assert.match(await send("Ты видела его голым?"), /не могу сказать наверняка.*остались наедине/);
  assert.match(await send(followUp), /мы остались вдвоём.*не сказали тебе/);
  assert.match(await send("Что значит дурачились?"), /Это всё, что я помню/);
  assert.equal(replies.length, 0);
  assert.equal(confirmedSofiaPhoneReply([encounter], "char-1", followUp, [
    { speaker_type: "user", content: question },
    { speaker_type: "user", content: "Что было в кафе?" },
  ]), null);
  assert.equal(confirmedSofiaPhoneReply([encounter], "roman", question), null);
  assert.equal(confirmedSofiaPhoneReply([encounter], "char-1", "Что было между тобой и Романом в кафе?"), null);
});

test("restores an active call, handles a message, and hangs up", async () => {
  const call = {
    id: "call-3",
    chat_id: 123,
    story_id: "story-1",
    caller_id: null,
    receiver_id: "char-1",
    call_type: "outgoing",
    status: "active",
    started_at: new Date().toISOString(),
  };
  const { phone, tables, ctx } = makeHarness({ calls: [call] });

  assert.equal(await phone.handleCallMessage(ctx, "Ты меня слышишь?"), true);
  assert.deepEqual(
    tables.call_messages.map((message) => message.speaker_type),
    ["user", "character"]
  );
  const latestReply = ctx.replies.at(-1);
  const callbacks = latestReply.options.reply_markup.inline_keyboard.flat().map((button) => button.callback_data);
  assert.ok(callbacks.includes("phone_hangup"));
  assert.ok(callbacks.includes("phone_invite_menu"));

  await phone.hangup(ctx);
  assert.equal(tables.calls[0].status, "completed");
  assert.ok(tables.calls[0].ended_at);
});

test("exposes the ordered active call transcript and links the call to its story", async () => {
  const call = {
    id: "call-handoff",
    chat_id: 123,
    story_id: null,
    caller_id: null,
    receiver_id: "char-1",
    call_type: "outgoing",
    status: "active",
    started_at: new Date().toISOString(),
  };
  const sharedTables = {
    calls: [call],
    call_messages: [
      { call_id: "call-handoff", speaker_type: "user", character_id: null, content: "Пойдём в кафе." },
      { call_id: "call-handoff", speaker_type: "character", character_id: "char-1", content: "Давай." },
    ],
    messages: [],
  };
  const { phone, tables } = makeHarness({ calls: [call], story: null, sharedTables, orderCallMessages: true });

  const snapshot = await phone.getActiveCallForStory(123);
  assert.equal(snapshot.call.id, "call-handoff");
  assert.deepEqual(snapshot.transcript.map((message) => message.content), ["Пойдём в кафе.", "Давай."]);

  assert.equal(await phone.linkActiveCallToStory(123, { id: "story-from-call", characters: [] }, "wrong-call"), false);
  assert.equal(tables.calls[0].story_id, null);
  const linked = await phone.linkActiveCallToStory(123, { id: "story-from-call", characters: [] }, call.id);
  assert.equal(linked, true);
  assert.equal(tables.calls[0].story_id, "story-from-call");

  const restarted = makeHarness({
    calls: [tables.calls[0]],
    story: null,
    sharedTables: tables,
  });
  const restored = await restarted.phone.getActiveCallForStory(123);
  assert.equal(restored.call.storyHandoffStoryId, "story-from-call");
  assert.equal(restored.call.callContext, "");
});

test("marks an old ringing call as missed instead of blocking new calls", async () => {
  const call = {
    id: "call-expired",
    chat_id: 123,
    story_id: "story-1",
    caller_id: "char-1",
    receiver_id: null,
    call_type: "incoming",
    status: "ringing",
    started_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
  };
  const { phone, tables, ctx } = makeHarness({ calls: [call] });

  await phone.startCall(ctx, "char-1");

  assert.equal(tables.calls[0].status, "missed");
  assert.equal(tables.calls.length, 2);
  assert.equal(tables.calls[1].status, "active");
});

test("expires a ringing call in the same process after two minutes", async () => {
  const { phone, tables, ctx } = makeHarness();

  await phone.initiateIncomingCall(
    ctx.chat.id,
    { id: "char-1", name: "Алина", age: 24 },
    { id: "story-1", scene: "Кафе" }
  );

  const originalNow = Date.now;
  try {
    Date.now = () => originalNow() + 3 * 60 * 1000;
    await phone.startCall(ctx, "char-1");
  } finally {
    Date.now = originalNow;
  }

  assert.equal(tables.calls[0].status, "missed");
  assert.equal(tables.calls[1].status, "active");
});

test("closes an active call older than 24 hours after restart", async () => {
  const call = {
    id: "call-old-active",
    chat_id: 123,
    story_id: "story-1",
    caller_id: null,
    receiver_id: "char-1",
    call_type: "outgoing",
    status: "active",
    started_at: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
  };
  const { phone, tables, ctx } = makeHarness({ calls: [call] });

  await phone.hangup(ctx);
  assert.equal(tables.calls[0].status, "completed");
  assert.equal(tables.calls.length, 1);
  assert.match(ctx.replies[0].message, /нет активного звонка/i);
});

test("rejects underage and malformed ages for phone calls", async () => {
  for (const age of [17, 121, "18 лет", "unknown", ""]) {
    const character = { id: "char-1", name: "Персонаж", age };
    const { phone, tables, ctx } = makeHarness({ characters: [character] });

    await phone.startCall(ctx, character.id);
    assert.equal(tables.calls.length, 0, `age ${JSON.stringify(age)} must be rejected`);
    assert.match(ctx.replies[0].message, /не найден|не подходит/i);
  }
});

test("keeps a call active and returns a fallback when AI providers fail", async () => {
  const { phone, tables, ctx } = makeHarness({ providerFails: true });

  await phone.startCall(ctx, "char-1");

  assert.equal(tables.calls.length, 1);
  assert.equal(tables.calls[0].status, "active");
  assert.equal(tables.calls[0].continuity_pending_messages, 1, "outgoing call greeting must be included in continuity");
  assert.ok(tables.call_messages.some((message) =>
    message.content.includes("Связь немного прерывается")
  ));
  assert.match(ctx.replies.map((item) => item.message || "").join(" "), /Звонок начат/);
  const controlMessages = ctx.replies.filter((item) => item.options?.reply_markup?.inline_keyboard);
  assert.equal(controlMessages.length, 1, "only the latest character reply should expose controls");
  const callbacks = controlMessages[0].options.reply_markup.inline_keyboard.flat().map((button) => button.callback_data);
  assert.ok(callbacks.includes("phone_hangup"));
  assert.ok(callbacks.includes("phone_invite_menu"));
});


test("serializes concurrent phone messages so transcript order stays user/character", async () => {
  const call = {
    id: "call-concurrent",
    chat_id: 123,
    story_id: "story-1",
    caller_id: null,
    receiver_id: "char-1",
    call_type: "outgoing",
    status: "active",
    started_at: new Date().toISOString(),
    controls_message_id: 99,
  };
  const { phone, tables, ctx, editedReplyMarkup } = makeHarness({
    calls: [call],
    providerDelayMs: 20,
    providerReplies: ["Привет, я тебя слышу.", "Расскажи, что случилось."],
  });

  await Promise.all([
    phone.handleCallMessage(ctx, "Первое сообщение"),
    phone.handleCallMessage(ctx, "Второе сообщение"),
  ]);

  assert.deepEqual(
    tables.call_messages.map((message) => [message.speaker_type, message.content]),
    [
      ["user", "Первое сообщение"],
      ["character", "Привет, я тебя слышу."],
      ["user", "Второе сообщение"],
      ["character", "Расскажи, что случилось."],
    ]
  );
  assert.equal(editedReplyMarkup.length, 2, "each earlier reply keyboard should be removed before the next reply");
  const characterReplies = ctx.replies.filter((item) => item.options?.reply_markup?.inline_keyboard);
  assert.equal(characterReplies.length, 2);
  assert.ok(characterReplies.at(-1).options.reply_markup.inline_keyboard.length);
});




test("prevents overlapping outgoing calls across the two shared-world accounts", async () => {
  const sharedTables = { calls: [], call_messages: [], messages: [] };
  const normalizeChatId = (value) => ["123", "456"].includes(String(value)) ? "shared-world" : String(value);
  const tails = new Map();
  const withChatLock = async (chatId, task) => {
    const key = normalizeChatId(chatId);
    const previous = tails.get(key) || Promise.resolve();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const tail = previous.then(() => gate);
    tails.set(key, tail);
    await previous;
    try {
      return await task();
    } finally {
      release();
      if (tails.get(key) === tail) tails.delete(key);
    }
  };

  const first = makeHarness({ sharedTables, chatId: 123, normalizeChatId, withChatLock });
  const second = makeHarness({ sharedTables, chatId: 456, normalizeChatId, withChatLock });

  await Promise.all([
    first.phone.startCall(first.ctx, "char-1"),
    second.phone.startCall(second.ctx, "char-1"),
  ]);

  assert.equal(sharedTables.calls.length, 1);
  assert.equal(sharedTables.calls[0].chat_id, "shared-world");
  assert.equal(sharedTables.calls[0].status, "active");
});

test("shares active-call cache across the two authorized world accounts", async () => {
  const normalizeChatId = (value) =>
    ["123", "456"].includes(String(value)) ? "shared-world" : String(value);
  const { phone, tables, ctx } = makeHarness({
    chatId: 123,
    normalizeChatId,
  });

  await phone.startCall(ctx, "char-1");
  assert.equal(tables.calls.length, 1);
  assert.equal(tables.calls[0].status, "active");

  // The second Telegram account must see and finish the same in-memory call.
  ctx.chat.id = 456;
  await phone.hangup(ctx);

  assert.equal(tables.calls[0].status, "completed");
  assert.equal(await phone.isCallActive(123), false);
  assert.ok(ctx.replies.some((item) => /Звонок завершён/.test(item.message || "")));
});

test("prevents duplicate active calls when two start requests arrive together", async () => {
  const { phone, tables, ctx } = makeHarness({ providerDelayMs: 20 });

  await Promise.all([
    phone.startCall(ctx, "char-1"),
    phone.startCall(ctx, "char-1"),
  ]);

  assert.equal(tables.calls.length, 1);
  assert.equal(tables.calls[0].status, "active");
});


test("does not create an incoming call for a story that is no longer active", async () => {
  const { phone, tables, sentMessages } = makeHarness();
  const started = await phone.initiateIncomingCall(
    123,
    { id: "char-1", name: "Алина", age: 24 },
    { id: "story-1" },
    () => false
  );

  assert.equal(started, false);
  assert.equal(tables.calls.length, 0);
  assert.equal(sentMessages.length, 0);
});

test("cancels an incoming call if its story becomes inactive during creation", async () => {
  const { phone, tables, sentMessages } = makeHarness();
  let checks = 0;
  const started = await phone.initiateIncomingCall(
    123,
    { id: "char-1", name: "Алина", age: 24 },
    { id: "story-1" },
    () => ++checks < 6
  );

  assert.equal(started, false);
  assert.equal(tables.calls.length, 1);
  assert.equal(tables.calls[0].status, "missed");
  assert.ok(tables.calls[0].ended_at);
  assert.equal(sentMessages.length, 0);
});

test("does not accept an incoming call belonging to another chat", async () => {
  const call = {
    id: "call-other-chat",
    chat_id: 999,
    story_id: "story-1",
    caller_id: "char-1",
    receiver_id: null,
    call_type: "incoming",
    status: "ringing",
    started_at: new Date().toISOString(),
  };
  const { phone, tables, ctx } = makeHarness({ calls: [call] });

  await phone.acceptIncomingCall(ctx, call.id);

  assert.equal(tables.calls[0].status, "ringing");
  assert.equal(tables.call_messages.length, 0);
});


test("detects forbidden family roles in phone replies", () => {
  for (const text of [
    "А, папа, ты не поверишь!",
    "Я чувствую себя маленькой девочкой рядом с отцом.",
    "Папочка, я скучала.",
    "Это наши с отцом эротические игры.",
  ]) {
    assert.equal(containsForbiddenFamilyRole(text), true, text);
  }
  assert.equal(containsForbiddenFamilyRole("Макс, я рада твоему звонку."), false);
});


test("detects narration and invented Max lines in phone replies", () => {
  for (const text of [
    "София: София: — Ах, ты имеешь в виду вчерашний эксперимент?",
    "— Да, — ответил Макс, и в его голосе звучала удовлетворённость.",
    "Макс: Я тоже это помню.",
    "— Макс, ты просто феномен!",
  ]) {
    assert.equal(containsForbiddenPhoneFormat(text), true, text);
  }
  assert.equal(containsForbiddenPhoneFormat("Макс, я рада твоему звонку."), false);
  assert.equal(containsForbiddenPhoneFormat("Я отлично помню наш разговор и хочу продолжить."), false);
});


test("preserves a valid phone reply when the recall verifier adds forbidden formatting", () => {
  const draft = "Я помню наш разговор. Мне важно, что ты тогда сказал.";
  assert.equal(
    choosePhoneReplyAfterVerification(draft, "София: София: " + draft, "София"),
    draft
  );
  assert.equal(
    choosePhoneReplyAfterVerification(draft, "— Макс, я согласна, — ответила София.", "София"),
    draft
  );
});

test("uses a clean verified phone reply after removing a character label", () => {
  assert.equal(
    choosePhoneReplyAfterVerification("Черновик без фактов.", "София: Я тебя слушаю, Макс.", "София"),
    "Я тебя слушаю, Макс."
  );
});


test("preserves the generated reply when recall verification says it is uncertain", () => {
  const draft = "Да, Макс, мы пара. Я воспринимаю наши отношения именно так.";
  assert.equal(choosePhoneReplyAfterVerification(draft, "НЕ УВЕРЕНА", "София"), draft);
  assert.equal(choosePhoneReplyAfterVerification(draft, "", "София"), draft);
});

test("accepts direct answers about present relationship status", () => {
  const draft = "Да, Макс, мы пара. Я твоя девушка.";
  assert.equal(
    choosePhoneReplyAfterVerification(draft, "Да, Макс, мы пара. Я твоя девушка.", "София"),
    draft
  );
});



test("remembers a request for rough vulgar phone speech until the user changes it", () => {
  const transcript = [
    { speaker_type: "user", content: "Привет, как дела?" },
    { speaker_type: "character", content: "Нормально." },
    { speaker_type: "user", content: "Хочу, чтобы ты говорила грубо, вульгарно и с матами." },
    { speaker_type: "character", content: "Поняла." },
    { speaker_type: "user", content: "Ну и что ты хотела рассказать?" },
  ];
  assert.equal(getPhoneRequestedSpeechStyle(transcript), "rough");
  assert.match(buildPhoneRequestedSpeechStyleContext(transcript), /Немедленно соблюдай эту просьбу/);
  assert.match(buildPhoneRequestedSpeechStyleContext(transcript), /полноценный русский мат/);
});

test("allows a later request to stop using profanity during a phone call", () => {
  const transcript = [
    { speaker_type: "user", content: "Говори грубо и с матом." },
    { speaker_type: "user", content: "Теперь без мата, говори нормально." },
  ];
  assert.equal(getPhoneRequestedSpeechStyle(transcript), "default");
  assert.equal(buildPhoneRequestedSpeechStyleContext(transcript), "");
});

test("uses requested rough tone in generated phone prompts and provider fallback", async () => {
  const { phone, tables, ctx, requests } = makeHarness({
    calls: [{
      id: "call-rough",
      chat_id: 123,
      story_id: "story-1",
      caller_id: null,
      receiver_id: "char-1",
      call_type: "outgoing",
      status: "active",
      started_at: new Date().toISOString(),
    }],
  });

  await phone.handleCallMessage(ctx, "Хочу, чтобы ты говорила грубо, вульгарно и с матами.");

  assert.match(requests[0].messages[0].content, /ПРЯМАЯ ПРОСЬБА МАКСА О МАНЕРЕ РЕЧИ/);

  const failed = makeHarness({
    providerFails: true,
    calls: [{
      id: "call-rough-failed",
      chat_id: 123,
      story_id: "story-1",
      caller_id: null,
      receiver_id: "char-1",
      call_type: "outgoing",
      status: "active",
      started_at: new Date().toISOString(),
    }],
  });
  await failed.phone.handleCallMessage(failed.ctx, "Говори грубо и с матом.");
  assert.match(failed.tables.call_messages.at(-1).content, /блядь/);
});

test("formats phone history as role-based messages without duplicated speaker labels", () => {
  const history = formatPhoneHistory([
    { speaker_type: "user", content: "Мы виделись вчера?" },
    { speaker_type: "character", content: "Да, помню." },
  ]);
  assert.deepEqual(history, [
    { role: "user", content: "Мы виделись вчера?" },
    { role: "assistant", content: "Да, помню." },
  ]);
});

test("formats direct story journal with the correct speakers and newest facts", () => {
  const story = {
    characters: [{ id: "sofia", name: "София" }, { id: "artem", name: "Артём" }],
  };
  const journal = formatPhoneStoryJournal([
    { role: "user", content: "Я видел Артёма в кафе." },
    { role: "assistant", character_id: "sofia", content: "Я его там не встречала." },
    { role: "assistant", character_id: "artem", content: "Я был один." },
  ], story);
  assert.match(journal, /Макс: Я видел Артёма в кафе\./);
  assert.match(journal, /София: Я его там не встречала\./);
  assert.match(journal, /Артём: Я был один\./);
});

test("includes direct current-story messages in phone generation and keeps role-based call history clean", async () => {
  const story = {
    id: "story-1",
    title: "Тест",
    summary: "Краткое описание",
    characters: [{ id: "char-1", name: "Алина" }],
  };
  const storyMessages = [
    { story_id: "story-1", role: "user", content: "Артём сегодня не приходил.", character_id: null, created_at: "2026-12-01T10:00:00Z" },
    { story_id: "story-1", role: "assistant", content: "Я не видела Артёма.", character_id: "char-1", created_at: "2026-12-01T10:01:00Z" },
  ];
  const { phone, ctx, requests } = makeHarness({ story, storyMessages });
  await phone.startCall(ctx, "char-1");
  await phone.handleCallMessage(ctx, "Ты помнишь, приходил ли Артём?");
  const generation = requests.filter((request) => request.model === "qwen/qwen3.8-27b")[1];
  const systemPrompt = generation.messages.find((item) => item.role === "system").content;
  assert.match(systemPrompt, /Артём сегодня не приходил/);
  const assistantHistory = generation.messages.filter((item) => item.role === "assistant");
  assert.ok(assistantHistory.some((item) => item.content === "Привет, я тебя слышу."));
  assert.ok(assistantHistory.every((item) => !item.content.startsWith("Алина:")));
});


test("phone prompts respect owner-defined character goals, initiative and behavior rules", async () => {
  const character = {
    id: "char-1",
    name: "Алина",
    age: 24,
    goals: "Открыть собственную студию.",
    initiative: 9,
    behavior_rules: "Не соглашается автоматически и действует самостоятельно.",
  };
  const { phone, ctx, requests } = makeHarness({ characters: [character] });
  await phone.startCall(ctx, character.id);
  const generation = requests.find((request) => request.model === "qwen/qwen3.8-27b");
  const systemPrompt = generation.messages.find((item) => item.role === "system").content;
  assert.match(systemPrompt, /Открыть собственную студию/);
  assert.match(systemPrompt, /9 из 10/);
  assert.match(systemPrompt, /Не соглашается автоматически/);
});

test("phone reply instruction prioritizes the latest user question and forbids repeating the previous answer", () => {
  const instruction = buildPhoneReplyInstruction([    { speaker_type: "user", content: "Мы с тобой пара?" },
    { speaker_type: "character", content: "Конечно, мы пара. Я очень дорожу тобой." },
    { speaker_type: "user", content: "Ты хочешь Артёма?" },
  ]);
  assert.match(instruction, /Последняя реплика Макса: «Ты хочешь Артёма\?»/);
  assert.match(instruction, /Не копируй предыдущий ответ целиком/);
  assert.match(instruction, /дай прямой ответ/);
  assert.match(instruction, /сохранив исходный смысл/);
  assert.match(instruction, /Последняя реплика Макса/);
  const otherCharacterInstruction = buildPhoneReplyInstruction([
    { speaker_type: "character", content: "Я говорила о своей фантазии." },
    { speaker_type: "user", content: "Что ты имела в виду?" },
  ], "Алина");
  assert.match(otherCharacterInstruction, /Предыдущая реплика персонажа Алина/);
  assert.doesNotMatch(instruction, /Мы с тобой пара/);
});

test("phone greeting instruction is used when there is no user message yet", () => {
  assert.match(buildPhoneReplyInstruction([]), /Поздоровайся и начни разговор/);
});


test("detects an almost identical repeated phone reply", () => {
  const previous = "Макс, конечно, мы пара. Мы с тобой вместе уже так долго, и я для тебя очень важна. Ты для меня тоже очень значишься.";
  assert.equal(isPhoneReplyRepetition(previous, [
    { speaker_type: "user", content: "Ты хочешь Артёма?" },
    { speaker_type: "character", content: previous },
  ]), true);
});

test("does not flag a new concise answer as repetition", () => {
  assert.equal(isPhoneReplyRepetition("Нет, Макс, я не хочу Артёма. Я хочу быть с тобой.", [
    { speaker_type: "character", content: "Макс, конечно, мы пара. Я очень дорожу тобой." },
  ]), false);
});

test("detects obvious foreign and corrupted uppercase words in Russian phone replies", () => {
  assert.equal(hasPhoneLanguageArtifacts("Как Wich дать знать о чувствах?"), true);
  assert.equal(hasPhoneLanguageArtifacts("Ты для меня ОНЕКОВЕРНЫЙ."), true);
  assert.equal(hasPhoneLanguageArtifacts("Нет, Макс, я хочу быть с тобой."), false);
});

test("phone calls default to the strongest profanity level when no story level is set", () => {
  const context = buildPhoneAdultContext({ name: "Алина" });
  assert.match(context, /жёсткий/);
  assert.match(context, /полноценный русский мат/);
});

test("strong Russian profanity vocabulary is broad, varied, and available in adult phone calls", () => {
  const context = buildPhoneAdultContext({ name: "Артём" });
  assert.match(buildPhoneAdultContext({ name: "София" }),/предел допустимого, а не требование/);
  const vocabulary = [
    "долбоёб", "ебанина", "охуительно", "отъебись",
    "пиздёж", "выёбываться", "ебать-копать", "Я в полном ахуе",
  ];
  assert.ok(profanityDictionary.categories.strong.length >= 80);
  assert.ok(profanityDictionary.categories.extreme.length >= 80);
  assert.ok(profanityDictionary.categories.emotional_phrases.length >= 30);
  for (const word of vocabulary) assert.ok(context.includes(word), `missing vocabulary: ${word}`);
});


test("Sofia's free-mode phone voice uses open-relationship and vulgar style without inventing Max's actions", () => {
  const context = buildSofiaPhoneDynamicContext("София", "free_cuckold");
  assert.match(context, /СВОБОДНЫЕ ОТНОШЕНИЯ \/ КУКОЛД/);
  assert.match(context, /без сексуальной исключительности/);
  assert.match(context, /Артём, Влад, Дмитрий и Илья/);
  assert.match(context, /с Максом по умолчанию отвечай нежно/);
  assert.match(context, /Не выдумывай новые встречи/);
  assert.match(context, /Не приписывай Максу присутствие, участие, наблюдение, согласие/);
  assert.match(context, /Не играй госпожу/);
  assert.doesNotMatch(context, /CNC-фантазия/);
  assert.equal(buildSofiaPhoneDynamicContext("Алина", "free_cuckold"), "");
});

test("Sofia's Mistress-mode phone voice preserves the open-relationship agreement", () => {
  const context = buildSofiaPhoneDynamicContext("София", "mistress_slave");
  assert.match(context, /ГОСПОЖА \/ РАБ/);
  assert.match(context, /спокойную уверенность/);
  assert.match(context, /свободных отношени[яй]/iu);
  assert.match(context, /Макс занимает роль куколда/);
  assert.match(context, /Артём, Влад, Дмитрий и Илья/);
  assert.match(context, /Не пиши за Макса/);
  assert.doesNotMatch(context, /большим количеством естественного русского мата/);
});

test("Sofia phone calls refresh the active role mode on every reply", async () => {
  let currentMode = "mistress_slave";
  const { phone, ctx, requests } = makeHarness({
    characters: [{ id: "sofia", name: "София", age: 27 }],
    getSofiaMode: async () => currentMode,
    getRelationshipSettingsContext: async () =>
      buildRelationshipSettingsContext({ sofia_mode: currentMode }, "София"),
  });

  await phone.startCall(ctx, "sofia");
  const generationRequests = () => requests.filter((request) => request.model === "qwen/qwen3.8-27b");
  const firstGeneration = generationRequests()[0];
  assert.ok(firstGeneration, "initial Sofia phone reply should be generated");
  const mistressPrompt = firstGeneration.messages.find((message) => message.role === "system").content;
  assert.match(mistressPrompt, /ГОСПОЖА \/ РАБ/);
  assert.match(mistressPrompt, /Артём, Влад, Дмитрий и Илья/);
  assert.match(mistressPrompt, /Макс занимает роль куколда/);

  currentMode = "free_cuckold";
  await phone.handleCallMessage(ctx, "Расскажи о своих отношениях.");
  const secondGeneration = generationRequests()[1];
  assert.ok(secondGeneration, "follow-up Sofia phone reply should be generated");
  const freePrompt = secondGeneration.messages.find((message) => message.role === "system").content;
  assert.match(freePrompt, /СВОБОДНЫЕ ОТНОШЕНИЯ \/ КУКОЛД/);
  assert.match(freePrompt, /Артём, Влад, Дмитрий и Илья/);
  assert.match(freePrompt, /с Максом по умолчанию отвечай нежно/);

  const recallVerification = requests.filter((request) => request.model === "openai/gpt-oss-20b").at(-1);
  assert.ok(recallVerification, "phone recall verification should run after Sofia replies");
  const recallSystemPrompt = recallVerification.messages.find((message) => message.role === "system").content;
  assert.match(recallSystemPrompt, /АКТИВЕН РЕЖИМ/);
});

test("phone relationship context gives current global rules priority over call memories", () => {
  const context = buildPhoneRelationshipContext(
    "ГЛОБАЛЬНЫЕ ДОГОВОРЁННОСТИ: Моногамные отношения. Ручные правила: сообщать о новых партнёрах."
  );
  assert.match(context, /ПРИОРИТЕТНЫЙ КОНТЕКСТ/);
  assert.match(context, /Моногамные отношения/);
  assert.match(context, /Ручные правила/);
  assert.match(context, /приоритет над старыми расшифровками звонков/);
  assert.equal(buildPhoneRelationshipContext(""), "");
});

test("phone replies refresh global relationship settings on every turn", async () => {
  let currentSettings = "Свободные отношения";
  const { phone, ctx, requests } = makeHarness({
    getRelationshipSettingsContext: async () => currentSettings,
    providerReplies: ["Привет, я тебя слышу.", "Давай обсудим это спокойно."],
  });

  await phone.startCall(ctx, "char-1");
  currentSettings = "Моногамные отношения: сексуальная исключительность";
  await phone.handleCallMessage(ctx, "Какие у нас сейчас договорённости?");

  const generations = requests.filter((request) => request.model === "qwen/qwen3.8-27b");
  assert.equal(generations.length, 2);
  const firstPrompt = generations[0].messages.find((message) => message.role === "system").content;
  const secondPrompt = generations[1].messages.find((message) => message.role === "system").content;
  assert.match(firstPrompt, /Свободные отношения/);
  assert.match(secondPrompt, /Моногамные отношения: сексуальная исключительность/);
  assert.match(secondPrompt, /ПРИОРИТЕТНЫЙ КОНТЕКСТ ЭТОГО ЗВОНКА/);
});

test("Sofia's two role styles are exclusive while the open-relationship agreement persists", () => {
  const mistress = buildRelationshipSettingsContext({ sofia_mode: "mistress_slave" }, "София");
  assert.match(mistress, /покладистость/iu);
  assert.doesNotMatch(mistress, /ты — властная госпожа/iu);
  assert.match(mistress, /Макс занимает роль куколда/);
  assert.match(mistress, /Артём, Влад, Дмитрий и Илья/);

  const free = buildRelationshipSettingsContext({ sofia_mode: "free_cuckold" }, "София");
  assert.match(free, /РЕЖИМ «СВОБОДНЫЕ ОТНОШЕНИЯ \/ КУКОЛД»/);
  assert.match(free, /с Максом по умолчанию отвечай нежно/);
  assert.match(free, /Макс занимает роль куколда/);
  assert.match(free, /Артём, Влад, Дмитрий и Илья/);
  assert.doesNotMatch(free, /Только с Максом ты — властная госпожа/);

  const custom = buildRelationshipSettingsContext({
    sofia_mode: "free_cuckold",
    custom_rules: "Оба заранее сообщают друг другу о новых партнёрах.",
  }, "София");
  assert.match(custom, /РУЧНЫЕ ПРАВИЛА МАКСА/);
  assert.match(custom, /Оба заранее сообщают друг другу/);
});

test("Sofia's marital status is separate from the configurable relationship agreement", () => {
  assert.match(getDefaultRelationshipContext("София"), /София — жена Макса/);
  assert.doesNotMatch(getDefaultRelationshipContext("София"), /Свободные отношения/);
  assert.equal(getDefaultRelationshipContext("Алина"), "");
});

test("every phone call has an explicit adult-mode context, independent of story mode", () => {
  const context = buildPhoneAdultContext({ name: "Алина", speech_style: "прямая речь" }, "strong");
  assert.match(context, /ВСЕГДА РАБОТАЕТ В РЕЖИМЕ 18\+/);
  assert.match(context, /совершеннолетними/);
  assert.match(context, /прямой взрослый разговор о сексе/);
  assert.match(context, /жёсткий/);
  assert.match(context, /согласие/);
});

test("preserves the meaning of a character's previous fantasy when the user asks a short clarification", () => {
  const previous = "В моей фантазии ты и Артём вместе, а я наблюдаю за вами.";
  const context = buildFollowUpContinuityContext({
    latestUserMessage: "Я с ним? Это как?",
    previousCharacterMessage: previous,
    characterName: "София",
  });
  assert.match(context, /ты и Артём вместе, а я наблюдаю/);
  assert.match(context, /сохранив исходный смысл/);
  assert.match(buildConversationContinuityRules(), /Не отзывай их молча/);
  assert.match(buildConversationContinuityRules(), /Не меняй субъект, объект/);
});

test("story follow-up context uses the character's own previous statement, not another speaker", () => {
  const history = [
    { role: "assistant", character_id: "sofia", content: "Я предложила необычную фантазию." },
    { role: "assistant", character_id: "artem", content: "Я ничего об этом не знаю." },
    { role: "user", content: "Что ты имела в виду?" },
  ];
  const context = buildStoryFollowUpContext(history, { id: "sofia", name: "София" });
  assert.match(context, /Я предложила необычную фантазию/);
  assert.match(context, /Что ты имела в виду/);
  assert.doesNotMatch(context, /Я ничего об этом не знаю/);
});

test("phone recall verifier can use Sofia's personally known off-screen events as evidence", () => {
  const context = [
    "ДОЛГОСРОЧНЫЙ АРХИВ ФАКТОВ: подсказки",
    "ИЗВЕСТНЫЕ ТЕБЕ СОБЫТИЯ И ТЕКУЩАЯ ЖИЗНЬ:",
    "События, о которых ты лично знаешь:",
    "- 04.12.2026, 02:00: София встретилась с Артёмом.",
  ].join("\n");
  const evidence = extractPhoneWorldContext(context);
  assert.match(evidence, /София встретилась с Артёмом/);
  assert.equal(extractPhoneWorldContext("Нет сохранённых событий."), "");
});


test("Sofia's portrait accompanies phone greetings and replies", async () => {
  const portraitUrl = "https://example.invalid/sofia-mistress-fullbody-v6.png";
  const { phone, ctx, replies } = makeHarness({
    characters: [{
      id: "sofia-id",
      name: "София",
      age: 27,
      portrait_url: portraitUrl,
      portrait_18_url: portraitUrl,
    }],
  });

  await phone.startCall(ctx, "sofia-id");
  await phone.handleCallMessage(ctx, "Что нового?");

  const photoReplies = replies.filter((item) => item.photo);
  assert.equal(photoReplies.length, 2);
  assert.ok(photoReplies.every((item) => item.photo === portraitUrl));
  assert.match(photoReplies[0].options.caption, /София:/);
  assert.ok(photoReplies.every((item) => item.options?.reply_markup?.inline_keyboard));
});

test("Sofia's phone call falls back to text if no portrait is available", async () => {
  const { phone, ctx, replies } = makeHarness({
    characters: [{ id: "sofia-id", name: "София", age: 27 }],
  });

  await phone.startCall(ctx, "sofia-id");

  assert.equal(replies.some((item) => item.photo), false);
  assert.ok(replies.some((item) => /София:/.test(item.message || "")));
});


test("incoming Sofia calls hydrate her saved portrait before the call is accepted", async () => {
  const portraitUrl = "https://example.invalid/sofia-incoming-fullbody-v6.png";
  const { phone, ctx, tables, replies } = makeHarness({
    characters: [{
      id: "sofia-id",
      name: "София",
      age: 27,
      portrait_url: portraitUrl,
      portrait_18_url: portraitUrl,
    }],
  });

  await phone.initiateIncomingCall(
    123,
    { id: "sofia-id", name: "София", age: 27 },
    { id: "story-1", title: "Тест", scene: "Кафе" }
  );
  const callId = tables.calls[0].id;
  await phone.acceptIncomingCall(ctx, callId);

  const photoReplies = replies.filter((item) => item.photo);
  assert.equal(photoReplies.length, 1);
  assert.equal(photoReplies[0].photo, portraitUrl);
  assert.match(photoReplies[0].options.caption, /София:/);
});


test("an active phone call receives the refreshed story roster after a new participant joins", async () => {
  const sofia = { id: "sofia-id", name: "София", age: 27 };
  const anna = { id: "anna-id", name: "Анна", age: 26 };
  const story = {
    id: "story-1",
    title: "Тест приглашения",
    scene: "Кафе",
    characters: [sofia],
  };
  const { phone, ctx, requests } = makeHarness({
    characters: [sofia, anna],
    story,
    storyMessages: [{
      story_id: "story-1",
      role: "assistant",
      character_id: "anna-id",
      content: "Анна вошла в кафе и присоединилась к разговору.",
      created_at: new Date().toISOString(),
    }],
  });

  await phone.startCall(ctx, "sofia-id");
  const updatedStory = { ...story, characters: [sofia, anna] };
  assert.equal(phone.updateActiveCallStory(ctx.chat.id, updatedStory), true);

  await phone.handleCallMessage(ctx, "Что происходит в истории?");

  const prompt = requests.map((request) => request.messages.map((message) => message.content).join("\n")).join("\n");
  assert.match(prompt, /Анна вошла в кафе/, "the call character must see the latest story journal");
});

test("Mini App sends one phone turn without duplicate Telegram replies and rejects stale or handed-off conversations",async()=>{
  const call={id:"call-mini",chat_id:123,story_id:"story-1",receiver_id:"char-1",call_type:"outgoing",status:"active",started_at:new Date().toISOString()};
  const {phone,tables,ctx,replies}=makeHarness({calls:[call]});
  assert.equal(await phone.runMiniMessage(ctx,"wrong-call","Привет",null),false);
  assert.equal(await phone.runMiniMessage(ctx,call.id,"Привет",null,()=>false),false);
  assert.equal(tables.call_messages.length,0);
  assert.equal(await phone.runMiniMessage(ctx,call.id,"Привет",null),true);
  assert.deepEqual(tables.call_messages.map(m=>m.speaker_type),["user","character"]);
  assert.equal(replies.length,0);
  assert.equal(await phone.runMiniMessage(ctx,call.id,"Привет",null),false);
  assert.equal(tables.call_messages.length,2);
  assert.equal(await phone.linkActiveCallToStory(ctx.chat.id,{id:"story-1"},call.id),true);
  assert.equal(await phone.runMiniMessage(ctx,call.id,"Ещё сообщение",tables.call_messages[0].id),false);
  assert.equal(tables.call_messages.length,2);
});

test("retrying a durable city call after restart reuses the call and its notification", async () => {
  const character = { id: "char-1", name: "Алина", age: 24 };
  const story = { id: "story-1" };
  const id = "13dd745e-cc76-44e1-b575-276e66e68c1f";
  const first = makeHarness({ characters: [character] });
  assert.equal(await first.phone.initiateIncomingCall(123, character, story, null, "Повод", id), true);
  assert.equal(first.tables.calls[0].id, id);
  assert.equal(first.sentMessages.length, 1);

  const restarted = makeHarness({ characters: [character], sharedTables: first.tables });
  assert.equal(await restarted.phone.initiateIncomingCall(123, character, story, null, "Повод", id), true);
  assert.equal(restarted.tables.calls.length, 1);
  assert.equal(restarted.sentMessages.length, 0);
});

test("Sofia starts normally and can bring up a completed encounter on a later relevant turn", async () => {
  const startedAt = "2026-12-06T09:00:00Z";
  const encounter = {
    sofiaId: "sofia", zoneId: "gymshower", participants: [{ id: "roman", name: "Роман" }],
    startedAt, endedAt: "2026-12-06T09:30:00Z", intimate: true,
    details: ["После тренировки мы остались в душевой вдвоём."],
  };
  const history = [encounter];
  assert.equal(spontaneousSofiaPhoneReply([{ ...encounter, endedAt: null }], "sofia"), null);
  assert.equal(spontaneousSofiaPhoneReply([{ ...encounter, intimate: false }], "sofia"), null);
  assert.equal(spontaneousSofiaPhoneReply(history, "roman"), null);

  let initiativeReads = 0;
  const { phone, tables, ctx } = makeHarness({
    story: null, characters: [{ id: "sofia", name: "София", age: 27 }], orderCallMessages: true,
    getSpontaneousEncounterReply: character => {
      initiativeReads++;
      return sofiaPhoneOpenings(history, character.id)[0];
    },
    getConfirmedEncounterReply: (character, chatId, query, previousTurns) =>
      confirmedSofiaPhoneReply(history, character.id, query, previousTurns),
  });
  await phone.startCall(ctx, "sofia");
  const greeting = tables.call_messages[0];
  assert.equal(greeting.speaker_type, "character");
  assert.doesNotMatch(greeting.content, /Я тебе изменила/);
  assert.equal(initiativeReads, 0);
  const send = async text => {
    assert.equal(await phone.runMiniMessage(ctx, tables.calls[0].id, text, tables.call_messages.at(-1).id), true);
    return tables.call_messages.at(-1).content;
  };
  assert.doesNotMatch(await send("Что нового?"), /Я тебе изменила/);
  assert.doesNotMatch(await send("Ты любишь музыку?"), /Я тебе изменила/);
  assert.equal(await send("Что у тебя нового?"), "Есть кое-что личное. У тебя есть минутка?");
  assert.match(await send("Да, расскажи"), /Я тебе изменила.*в душевой фитнес-клуба.*Роман/);
  assert.equal(initiativeReads, 2);
  await send("Расскажи");
  assert.match(tables.call_messages.at(-1).content, /После тренировки мы остались в душевой вдвоём/);
});

test("discussion call persists its selected encounter and recovers a failed opening write once", async () => {
  const encounterId = "a".repeat(32);
  const options = {
    story: null, characters: [{ id: "sofia", name: "София", age: 27 }],
    resolveEncounterCharacter: (chatId, id) => id === encounterId ? "sofia" : null,
    getSpontaneousEncounterReply: (character, chatId, id, selected) => {
      assert.equal(id, encounterId);
      assert.equal(selected, true);
      return { encounterId, text: "Макс, я помню встречу." };
    },
    getConfirmedEncounterReply: (character, chatId, query, previous, id) => {
      assert.equal(id, encounterId);
      return "Продолжаю о той встрече.";
    },
  };
  const initial = makeHarness({ ...options, failOpeningWrite: true });
  assert.equal(await initial.phone.runMiniAction(initial.ctx, "discuss", "b".repeat(32)), false);
  await assert.rejects(initial.phone.runMiniAction(initial.ctx, "discuss", encounterId), /opening write interrupted/);
  const callId = initial.tables.calls[0].id;
  assert.equal(initial.tables.call_messages.length, 0);
  const restarted = makeHarness({ ...options, sharedTables: initial.tables });
  assert.equal(await restarted.phone.recoverActiveGreeting(123, callId), true);
  assert.equal(await restarted.phone.recoverActiveGreeting(123, callId), false);
  assert.deepEqual(initial.tables.call_messages.map(row => row.content), ["Макс, я помню встречу."]);
  assert.equal(await restarted.phone.runMiniMessage(restarted.ctx, callId, "Расскажи", initial.tables.call_messages[0].id), true);
  assert.equal(initial.tables.call_messages.at(-1).content, "Продолжаю о той встрече.");
});

test("natural conversation guidance applies to callers other than Sofia", async () => {
  const { phone, ctx, requests } = makeHarness({
    story: null,
    characters: [{ id: "roman", name: "Роман", age: 32, speech_style: "Коротко и по делу" }],
  });
  await phone.startCall(ctx, "roman");
  const prompt = requests.find(request => request.messages[0]?.content.includes("Ты — Роман")).messages[0].content;
  assert.match(prompt, /Коротко и по делу/);
  assert.match(prompt, /Друг, незнакомец и коллега ответят по-разному/);
  assert.match(prompt, /Если собеседник сменил тему/);
});

test("call generation receives current character-scoped learning hints without making them memory", async () => {
  const reads=[];
  let enabled=true;
  const { phone, ctx, requests, tables } = makeHarness({
    getLearningContext: async (chatId, character, story) => {
      reads.push([chatId,character.id,story.id]);
      return enabled ? "МЯГКАЯ ПОДСКАЗКА: говори короткими фразами." : "";
    },
    providerReplies:["Привет, я тебя слышу.","Завтра зайду после работы."],
  });
  await phone.startCall(ctx,"char-1");
  enabled=false;
  await phone.handleCallMessage(ctx,"Когда ты зайдёшь?");
  const prompts=requests.filter(r=>r.model==="qwen/qwen3.8-27b").map(r=>r.messages[0].content);
  assert.match(prompts[0],/МЯГКАЯ ПОДСКАЗКА/);
  assert.doesNotMatch(prompts[1],/МЯГКАЯ ПОДСКАЗКА/);
  assert.deepEqual(reads,[[123,"char-1","story-1"],[123,"char-1","story-1"]]);
  assert.doesNotMatch(JSON.stringify(tables.call_messages),/МЯГКАЯ ПОДСКАЗКА/);
});

test("Sofia's simulated gift thank-you is available in the City, once, without a Telegram notification", async()=>{
  const character={id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:28};
  const id="13dd745e-cc76-44e1-b575-276e66e68c1f";
  const context="[city_gift_thanks:flowers_order] София благодарит за букет.";
  const {phone,tables,ctx,sentMessages,replies}=makeHarness({characters:[character],story:null,providerFails:true});
  assert.equal(await phone.initiateIncomingCall(123,character,null,async()=>true,context,id,{notifyTelegram:false}),true);
  assert.equal(await phone.initiateIncomingCall(123,character,null,async()=>true,context,id,{notifyTelegram:false}),true);
  assert.equal(tables.calls.length,1);
  assert.equal(tables.calls[0].status,"ringing");
  assert.deepEqual(sentMessages,[]);
  assert.equal(await phone.runMiniAction(ctx,"accept",id),true);
  assert.equal(tables.calls[0].status,"active");
  assert.equal(tables.call_messages.length,1);
  assert.match(tables.call_messages[0].content,/букетом.*Спасибо/);
  assert.ok(replies.every(x=>typeof x.message!=="string"),"the greeting is stored in the City, not also sent to Telegram");
});

test("Sofia's ordinary restaurant call cannot store an invented home location even if the verifier repeats it",async()=>{
  const character={id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:28};
  const {phone,ctx,tables,requests}=makeHarness({
    story:null,characters:[character],getPhoneLocation:async()=>({kind:"public",id:"restaurant"}),
    providerReplies:["Привет, Макс!","Сижу дома, отдыхаю. А ты где?"],
  });
  await phone.startCall(ctx,character.id);
  await phone.handleCallMessage(ctx,"Как вечер?");
  const answer=tables.call_messages.at(-1).content;
  assert.doesNotMatch(answer,/дома/iu);
  assert.match(answer,/в ресторане/iu);
  assert.match(answer,/А ты где/iu);
  const primary=requests.filter(r=>r.model==="qwen/qwen3.8-27b");
  assert.ok(primary.length>=2);
  for(const request of primary)assert.match(request.messages[0].content.slice(0,700),/ресторан/iu);
  const proof=requests.filter(r=>r.model==="openai/gpt-oss-20b").at(-1).messages[1].content;
  assert.match(proof.slice(0,750),/ресторан/iu);
  assert.doesNotMatch(JSON.stringify(tables.call_messages),/Сижу дома/iu);
});

test("location is checked again after the verifier, even when the actor moved mid-turn",async()=>{
  const character={id:"sofia",name:"София",age:28};
  for (const [next,expected] of [
    [{kind:"public",id:"park"},"Я сейчас в парке."],
    [null,"Сейчас не могу точно сказать, где я."],
  ]){
    let moved=false;
    const {phone,ctx,tables}=makeHarness({
      story:null,characters:[character],providerReplies:["Алло, Макс!","Я сейчас в ресторане."],
      getPhoneLocation:async()=>{
        if (moved && !next)throw new Error("world unavailable");
        return moved?next:{kind:"public",id:"restaurant"};
      },
      verifyReply:text=>{if(text.includes("ресторане"))moved=true;return text;},
    });
    await phone.startCall(ctx,character.id);
    await phone.handleCallMessage(ctx,"Как проходит вечер?");
    assert.equal(tables.call_messages.at(-1).content,expected);
    assert.ok(moved);
  }
});

test("a verifier cannot introduce a false location into a sound phone reply",async()=>{
  const character={id:"sofia",name:"София",age:28};
  const reply="Давно хотела с тобой поговорить.";
  const {phone,ctx,tables}=makeHarness({
    story:null,characters:[character],providerReplies:["Алло, Макс!",reply],
    getPhoneLocation:async()=>({kind:"public",id:"restaurant"}),
    verifyReply:text=>text===reply?"Сижу дома.":text,
  });
  await phone.startCall(ctx,character.id);
  await phone.handleCallMessage(ctx,"Как вечер?");
  assert.equal(tables.call_messages.at(-1).content,reply);
});

test("Sofia's live phone reply and recall verifier use current shared-home confirmation", async () => {
  let home=false;
  const {phone,ctx,requests}=makeHarness({
    story:null,characters:[{id:"sofia",name:"София",age:27}],
    confirmSharedHomePresence:async (chatId,c)=>Number(chatId)===123&&c.id==="sofia"&&home,
    providerReplies:["Привет, Макс!","Спасибо, зай. Мне правда легче, когда ты рядом."],
  });
  await phone.startCall(ctx,"sofia");
  const opening=requests.find(r=>r.model==="qwen/qwen3.8-27b").messages[0].content;
  assert.doesNotMatch(opening,/сейчас в общем доме|физически находишься в другом месте/);
  assert.match(opening,/Не придумывай, что он в офисе/);
  home=true;
  await phone.handleCallMessage(ctx,"Ты моя бедненькая");
  const latest=requests.filter(r=>r.model==="qwen/qwen3.8-27b").at(-1).messages[0].content;
  assert.match(latest,/ты и Макс сейчас в общем доме/);
  assert.match(latest,/Точное время его прихода неизвестно/);
  assert.match(latest,/На искреннюю заботу Макса отвечай тепло/);
  assert.match(latest,/установленный статус супругов Софии и Макса/);
  const verify=requests.filter(r=>r.model==="openai/gpt-oss-20b").at(-1).messages[1].content;
  assert.match(verify,/ты и Макс сейчас в общем доме/);
});

test("Sofia's warm phone tone takes priority over old requests for rough speech",()=>{
  const history=[{speaker_type:"user",content:"Говори грубо и с матом."}];
  const sofia=buildPhoneRequestedSpeechStyleContext(history,"София");
  assert.match(sofia,/без грубости, унижений, оскорблений и приказного тона/);
  assert.doesNotMatch(sofia,/полноценный русский мат/);
  assert.match(sofia,/Макс прямо попросил крепкие слова/);
  assert.match(sofia,/не направлен на Макса/);
  assert.match(buildPhoneRequestedSpeechStyleContext(history,"Алина"),/полноценный русский мат/);
});

test("Sofia distinguishes an emotional outburst, an explicit request and a later opt-out", () => {
  const turns = (...lines) => lines.map(content => ({speaker_type:"user", content}));
  const defaultTone = buildPhoneRequestedSpeechStyleContext(turns("Вот же блядь!"), "София");
  assert.match(defaultTone, /не означает запрет мата/);
  assert.doesNotMatch(defaultTone, /прямо попросил/);
  const strong = buildPhoneRequestedSpeechStyleContext(turns("Говори матом", "Расскажи, как день?"), "София");
  assert.match(strong, /прямо попросил/);
  const clean = buildPhoneRequestedSpeechStyleContext(turns("Говори матом", "Теперь без мата", "А потом?"), "София");
  assert.match(clean, /попросил говорить без мата/);
  assert.doesNotMatch(clean, /прямо попросил/);
  const renewed = buildPhoneRequestedSpeechStyleContext(turns("Без мата", "Можешь использовать нецензурные слова."), "София");
  assert.match(renewed, /прямо попросил/);
});

test("ordinary Sofia calls preserve her natural expletive without a special command", async () => {
  const {phone,ctx,tables,requests} = makeHarness({
    story:null,characters:[{id:"sofia",name:"София",age:27}],
    providerReplies:["Привет, Макс!","Охуеть, как же ты меня рассмешил. Я даже слова забыла."],
    verifyReply: text => text.replace(/^Охуеть, как/u,"Как"),
  });
  await phone.startCall(ctx,"sofia");
  await phone.handleCallMessage(ctx,"У тебя даже будильник, наверное, просит ещё пять минут.");
  const generation = requests.filter(r=>r.model==="qwen/qwen3.8-27b").at(-1).messages[0].content;
  const compact = limitProviderMessages([{role:"system",content:generation}], 5000, {systemBudgetChars:2000});
  assert.match(compact[0].content,/Не жди команды от Макса/);
  assert.match(compact[0].content,/На спокойный вопрос.*отвечай обычно/);
  assert.match(tables.call_messages.at(-1).content,/^Охуеть/);
});

test("Sofia's interjection guard does not undo factual corrections or explicit clean style",()=>{
  const draft="Блядь, мы виделись вчера.";
  const options={preserveSofiaInterjections:true};
  assert.equal(choosePhoneReplyAfterVerification(draft,"Мы виделись на прошлой неделе.","София",undefined,options),"Мы виделись на прошлой неделе.");
  assert.equal(choosePhoneReplyAfterVerification(draft,"Мы виделись вчера.","София"),"Мы виделись вчера.");
  assert.equal(choosePhoneReplyAfterVerification(draft,"Мы виделись вчера.","Алина",undefined,options),"Мы виделись вчера.");
});

test("returning a missed City call uses its original caller and reason without Telegram output",async()=>{
  const started_at=new Date(Date.now()-180_000).toISOString();
  const missed={id:"missed-alina",chat_id:123,caller_id:"char-1",call_type:"incoming",status:"missed",context:"обсудить студию",started_at};
  const calls=[missed,{...missed,id:"rejected",status:"declined"},{...missed,id:"other-account",chat_id:456},
    {...missed,id:"outgoing",call_type:"outgoing"},{...missed,id:"expired",status:"ringing"}];
  const a=makeHarness({calls:calls.slice(0,4),providerFails:true});
  for(const id of ["missing","rejected","other-account","outgoing"])
    assert.equal(await a.phone.runMiniAction(a.ctx,"callback",id),false);
  assert.equal(await a.phone.runMiniAction(a.ctx,"callback",missed.id),true);
  assert.equal(a.tables.calls.length,5);
  assert.equal(a.tables.calls[0].status,"missed");
  assert.equal(a.tables.calls.at(-1).receiver_id,"char-1");
  assert.match(a.tables.call_messages[0].content,/перезвонил.*обсудить студию/u);
  assert.deepEqual(a.sentMessages,[]);
  assert.deepEqual(a.replies,[]);
  assert.equal(await a.phone.runMiniAction(a.ctx,"callback",missed.id),false);
  const returnId=a.tables.calls.at(-1).id;
  assert.equal(await a.phone.runMiniAction(a.ctx,"hangup",returnId),true);
  const otherWorker=makeHarness({sharedTables:a.tables,providerReplies:["Обычный звонок."]});
  let reason;
  assert.equal(await otherWorker.phone.runMiniAction(otherWorker.ctx,"callback",missed.id,()=>true,r=>{reason=r;}),false);
  assert.equal(reason,"callback_already_returned");
  assert.equal(a.tables.calls.length,5,"stale button never opens another call");
  assert.equal(await otherWorker.phone.runMiniAction(otherWorker.ctx,"start",missed.caller_id),true);
  assert.equal(a.tables.call_messages.at(-1).content,"Обычный звонок.");
  const b=makeHarness({calls:[{...calls.at(-1),context:""}],providerFails:true,failOpeningWrite:true});
  await assert.rejects(b.phone.runMiniAction(b.ctx,"callback","expired"),/opening write interrupted/);
  const reboot=makeHarness({sharedTables:b.tables,providerFails:true});
  assert.equal(await reboot.phone.recoverActiveGreeting(123,b.tables.calls.at(-1).id),true);
  assert.match(b.tables.call_messages[0].content,/Повод уже не вспомню/u);
  assert.deepEqual(reboot.sentMessages,[]);
});

test("City phone returns the current game time from the paused clock, not the model or the device", async () => {
  const call = { id:"call-clock", chat_id:123, receiver_id:"char-1", call_type:"outgoing",
    status:"active", started_at:new Date().toISOString() };
  const chatReads = [];
  const {phone,tables,ctx,requests} = makeHarness({
    calls:[call],
    characters:[{ id:"char-1", name:"София", age:28 }],
    providerFails:true,
    getCallCityClock: async chatId => {
      chatReads.push(chatId);
      return {rate:4,revision:9,paused:true,realAnchorMs:0,cityAnchorMs:Date.parse("2030-01-02T22:17:00Z")};
    },
  });
  assert.equal(await phone.runMiniMessage(ctx,call.id,"Сколько сейчас время?",null),true);
  assert.equal(tables.call_messages.at(-1).content,"Сейчас 22:17 по часам Города.");
  assert.equal(tables.call_messages.at(-1).speaker_type,"character");
  assert.deepEqual(chatReads,[123]);
  assert.equal(requests.length,0);
  assert.equal(ctx.replies.length,0);
});

test("City clock fallback does not substitute wall time and does not intercept unrelated questions", async () => {
  const call = { id:"call-clock-unavailable", chat_id:123, receiver_id:"char-1", call_type:"outgoing",
    status:"active", started_at:new Date().toISOString() };
  let reads = 0;
  const {phone,tables,ctx} = makeHarness({calls:[call],getCallCityClock:async()=>{reads++;return null;}});
  assert.equal(await phone.handleCallMessage(ctx,"Который сейчас час?"),true);
  assert.equal(tables.call_messages.at(-1).content,"Сейчас не могу свериться с часами Города.");
  assert.equal(await phone.handleCallMessage(ctx,"Сколько сейчас времени займёт дорога?"),true);
  assert.equal(reads,1);
});

test("the City phone answers the repeated Артём question from verified past participation without a model guess",async()=>{
  const {phoneAttendanceName,phoneWitnessedSceneName,readPhoneStoryAttendance,formatPhoneStoryAttendance}=await import("../src/phone-story-attendance.js");
  const question="Ты вспомнила был ли артем или нет?";
  assert.equal(phoneAttendanceName(question),"артем");
  assert.equal(phoneAttendanceName("Ты забыла, что Артём был там?"),"артем");
  for (const q of ["Артём был на пляже?", "Что делал Артём?", "Мог ли там быть Артём?"]) assert.equal(phoneAttendanceName(q),"");
  const witnessed="Лежу в спальне и вспомнила, то, что было у тебя с Артёмом на моих глазах";
  assert.equal(phoneWitnessedSceneName(witnessed),"артемом");
  assert.equal(phoneWitnessedSceneName("Помнишь, что было с Романом при мне?"),"романом");
  for(const unsafe of ["*Я вспомнил, что было у тебя с Артёмом при мне*","Что будет у тебя с Артёмом при мне?","Вспомнил, что было у тебя с Артёмом в клубе", "Вспомнил, что было у тебя с Артёмом и Романом при мне"]){
    assert.equal(phoneWitnessedSceneName(unsafe),"");
  }
  let allowDelivery=true;
  const proof=async(table,params)=>{
    if(table==="stories"){
      assert.equal(params.chat_id,"eq.123");
      assert.equal(params.world_id,"eq.world");
      return [{id:"foreign",chat_id:"123",world_id:"other"},{id:"scene-1",chat_id:"123",world_id:"world"}];
    }
    const links=[{story_id:"scene-1",character_id:"sofia"},{story_id:"scene-1",character_id:"artem"}];
    if(table==="story_characters")return links;
    if(table==="characters")return [{id:"sofia",name:"София",gender:"female"},{id:"artem",name:"Артём",gender:"male"}];
    assert.equal(table,"messages");
    assert.equal(params.story_id,"eq.scene-1");
    assert.equal(params.delivered_at,"not.is.null");
    const id=params.character_id.slice(3);
    return [{story_id:"scene-1",character_id:id,role:"assistant",delivered_at:id==="artem"&&!allowDelivery?null:"2026-12-11T20:04:00Z",
      content:id==="artem"?"Привет!":"Артём уже у стола."}];
  };
  const lookup=(query=question)=>readPhoneStoryAttendance(proof,{chatId:"123",worldId:"world",characterId:"sofia",query});
  for(const [text,expected] of [
    [question,/Да, помню.*Артём/],
    [witnessed,/Да, помню, Артём был в той сцене со мной\. Что именно ты вспомнил, Макс\?/],
  ]){
    const harness=makeHarness({story:null,characters:[{id:"sofia",name:"София",age:27}],
      getConfirmedEncounterReply:async(character,chatId,query,previous,encounterId,callStory)=>{
        assert.equal(character.id,"sofia");
        assert.ok(!callStory);
        return formatPhoneStoryAttendance(await lookup(query));
      }});
    await harness.phone.startCall(harness.ctx,"sofia");
    const callId=harness.tables.calls[0].id;
    const before=harness.requests.length;
    assert.equal(await harness.phone.runMiniMessage(harness.ctx,callId,text,harness.tables.call_messages.at(-1)?.id),true);
    assert.match(harness.tables.call_messages.at(-1).content,expected);
    assert.equal(harness.requests.slice(before).filter(r=>r.messages?.[0]?.content?.includes("Ты — София")).length,0);
  }
  assert.equal(await lookup("Я вспомнил, что было у тебя с Владом при мне"),null);
  allowDelivery=false;
  assert.equal(await lookup(),null);
  assert.equal(await lookup(witnessed),null);
});

test("held call resumes despite an unanswered ringing call that already expired",async t=>{
 const {phone,tables,ctx}=makeHarness({providerFails:true});
 await phone.startCall(ctx,"char-1");
 const held=tables.calls[0];
 await phone.holdCall(ctx);
 assert.equal(held.status,"held");
 assert.equal(await phone.initiateIncomingCall(123,{id:"char-1",name:"Алина",age:24},null,null,"позвонить позже",null,{notifyTelegram:false}),true);
 const later=Date.now()+3*60_000;
 t.mock.method(Date,"now",()=>later);
 assert.equal(await phone.runMiniAction(ctx,"resume",held.id),true);
 assert.equal(tables.calls[1].status,"missed");
 assert.equal(tables.calls[0].status,"active");
});

test("cold expiry keeps the call transcript and emits one normal completion with its original story",async()=>{
 const call={id:"old-thread",chat_id:123,story_id:"story-1",caller_id:null,receiver_id:"char-1",
  call_type:"outgoing",status:"active",started_at:new Date(Date.now()-25*3600000).toISOString()};
 const sharedTables={calls:[call],call_messages:[{id:"reply",call_id:call.id,speaker_type:"character",
  content:"Проект уже в работе.",created_at:call.started_at}],messages:[]};
 const completed=[];
 const options={sharedTables,onCallCompleted:evt=>completed.push(evt)};
 await makeHarness(options).phone.isCallActive(123);
 await makeHarness(options).phone.isCallActive(123);
 assert.equal(call.status,"completed");
 assert.equal(completed.length,1);
 assert.equal(completed[0].call.story.id,call.story_id);
 assert.equal(completed[0].status,"completed");
 assert.equal(completed[0].transcript[0].content,"Проект уже в работе.");
 assert.equal(sharedTables.call_messages.length,1);
});

test("restarting a standalone city call does not attach it to a different active story",async()=>{
 const call={id:"standalone-city",chat_id:123,story_id:null,caller_id:null,receiver_id:"char-1",
  call_type:"outgoing",status:"active",started_at:new Date().toISOString()};
 const {phone,requests}=makeHarness({calls:[call],story:{id:"later-story",title:"Другая сцена",scene:"Спальня"}});
 assert.equal(await phone.getActiveCallStoryId(123),null);
 assert.equal(await phone.isCallActive(123),true);
 assert.deepEqual(requests,[]);
});

test("several missed incoming calls do not block resuming a held call after restart",async()=>{
 const started_at=new Date(Date.now()-3*60_000).toISOString();
 const calls=[{id:"saved-held",chat_id:123,receiver_id:"char-1",call_type:"outgoing",status:"held",started_at},
  ...["missed-one","missed-two"].map(id=>({id,chat_id:123,caller_id:"char-1",call_type:"incoming",status:"ringing",started_at}))];
 const {phone,ctx,tables}=makeHarness({calls});
 assert.equal(await phone.runMiniAction(ctx,"resume","saved-held"),true);
 assert.deepEqual(tables.calls.map(row=>row.status),["active","missed","missed"]);
});

test("the ordinary City phone carries Дарья's interview and transcript without Telegram output",async()=>{
 const journalist={id:"char-1",name:"Дарья Лебедева",age:32};
 const context="[city_desk:0123456789abcdef0123456789abcdef:1:0] Предложить интервью.";
 let completion;
 const h=makeHarness({characters:[journalist],story:null,orderCallMessages:true,providerFails:true,
  onCallCompleted:async value=>{completion=value;}});
 const id="call-interview";
 assert.equal(await h.phone.initiateIncomingCall(123,journalist,null,null,context,id,{notifyTelegram:false}),true);
 assert.equal(await h.phone.initiateIncomingCall(123,journalist,null,null,context,id,{notifyTelegram:false}),true);
 assert.equal(h.tables.calls.length,1);
 assert.equal(await h.phone.runMiniAction(h.ctx,"accept",id),true);
 assert.match(h.tables.call_messages.at(-1).content,/итоги года/);
 for(const line of ["Да","Я оплатил освещение парка.","Я поддерживаю Софию.","Финансовый отчёт будет во вторник."]){
  const last=h.tables.call_messages.at(-1).id;
  assert.equal(await h.phone.runMiniMessage(h.ctx,id,line,last),true);
  assert.equal(await h.phone.runMiniMessage(h.ctx,id,line,last),false);
 }
 assert.equal(await h.phone.runMiniAction(h.ctx,"hangup",id),true);
 assert.equal(h.tables.calls[0].status,"completed");
 assert.match(completion.transcript.at(-1).content,/Без твоего «да» он не выйдет/);
 assert.equal(completion.call.callContext,context);
 assert.deepEqual(h.sentMessages,[]);
 assert.deepEqual(h.replies.filter(x=>x.message||x.photo),[]);
});

test("Sofia's Mini App phone grounds the actual New Year photo exchange without calling the generator",async()=>{
 const {replyToNewYearRecall}=await import("../src/living-world/new-year-attendance.js");
 const {citySofiaId}=await import("../src/city-sofia-wardrobe.js");
 const call={id:"new-year-call",chat_id:123,receiver_id:citySofiaId,
  call_type:"outgoing",status:"active",started_at:new Date().toISOString()};
 const {phone,tables,ctx}=makeHarness({calls:[call],story:null,characters:[{id:citySofiaId,name:"София",age:28}],providerFails:true,
  orderCallMessages:true,getConfirmedEncounterReply:(character,chatId,query,previousTurns)=>replyToNewYearRecall({
   world:{public_group_plans:[{location_id:"clublounge"}]},worldId:"phone-fixture",actorId:character.id,
   cityMs:Date.UTC(2027,0,3),realMs:Date.now(),query,previousTurns
  })});
 assert.equal(await phone.runMiniMessage(ctx,call.id,"Как провела новогоднюю ночь?",null),true);
 assert.match(tables.call_messages.at(-1).content,/не могу точно сказать/);
 assert.equal(await phone.runMiniMessage(ctx,call.id,"Так сильно напилась, что не помнишь?",tables.call_messages.at(-1).id),true);
 assert.match(tables.call_messages.at(-1).content,/Не знаю, пила ли я/);
 assert.doesNotMatch(tables.call_messages.at(-1).content,/не напивалась|не хочу вдаваться/);
 assert.equal(await phone.runMiniMessage(ctx,call.id,"Почему? У тебя секреты от меня?",tables.call_messages.at(-1).id),true);
 assert.match(tables.call_messages.at(-1).content,/Дело не в секретах/);

 assert.equal(await phone.runMiniMessage(ctx,call.id,"В новостях я видел фото с Алиной в клубе",tables.call_messages.at(-1).id),true);
 assert.match(tables.call_messages.at(-1).content,/постановочная карусель/);
 assert.doesNotMatch(tables.call_messages.at(-1).content,/друг(ая|ой) София|фотошоп|я была дома|я была в клубе/);
});

test("an authored City phone response commits memory only after saving the spoken line",async()=>{
 const line="Мы поговорили о музыке и решили собрать общий плейлист.";
 let remembered=0;
 const h=makeHarness({story:null,getConfirmedEncounterReply:async()=>({
   text:line,remember:async({savedMessage,callId})=>{
     assert.equal(savedMessage?.call_id,callId);
     assert.equal(savedMessage?.content,line);
     assert.ok(h.tables.call_messages.some(row=>row.id===savedMessage?.id));
     remembered++;
     return true;
   }
 })});
 await h.phone.startCall(h.ctx,"char-1");
 const call=h.tables.calls[0];
 assert.equal(await h.phone.runMiniMessage(h.ctx,call.id,"Расскажи про повторный вечер.",h.tables.call_messages.at(-1)?.id),true);
 assert.equal(h.tables.call_messages.at(-1).content,line);
 assert.equal(remembered,1);
});

test("Sofia's saved words reach the phone reply and fact checker, including a short follow-up",async()=>{
 const {citySofiaId}=await import("../src/city-sofia-wardrobe.js");
 const {limitProviderMessages}=await import("../src/story-context.js");
 const call={id:"saved-story",chat_id:123,receiver_id:citySofiaId,call_type:"outgoing",status:"active",started_at:new Date().toISOString()};
 const question="Ты помнишь наш компас?",asked=[],source="Я оставила синий компас в лодке.";
 const {phone,tables,ctx,requests}=makeHarness({calls:[call],story:null,characters:[{id:citySofiaId,name:"София",age:28}],
  orderCallMessages:true,providerReplies:["Конечно, я оставила компас в лодке.","Мы потом за ним вернулись.","Да, поговорим."],
  getSavedStoryEvidence:async args=>{asked.push(args);return source;}
 });
 for(const text of [question,"А потом?"]){
  const before=requests.length;
  assert.equal(await phone.runMiniMessage(ctx,call.id,text,tables.call_messages.at(-1)?.id??null),true);
  const recent=requests.slice(before).filter(r=>["qwen/qwen3.8-27b","openai/gpt-oss-20b"].includes(r.model));
  assert.ok(recent.some(r=>r.model==="qwen/qwen3.8-27b"));
  assert.ok(recent.some(r=>r.model==="openai/gpt-oss-20b"));
  for(const request of recent)assert.ok(limitProviderMessages(request.messages,12000).at(-1).content.includes(source));
 }
 assert.deepEqual(asked.map(a=>[a.character.id,a.chatId,a.query]),[[citySofiaId,123,question],[citySofiaId,123,question]]);
 assert.equal(await phone.runMiniMessage(ctx,call.id,"Давай поговорим о работе.",tables.call_messages.at(-1).id),true);
 assert.equal(asked.length,2);
});

test("the web phone keeps old words and current place separate even after context clipping",async()=>{
 const {citySofiaId}=await import("../src/city-sofia-wardrobe.js");
 const {limitProviderMessages}=await import("../src/story-context.js");
 const {getProviderContextLimit,getProviderSystemContextLimit}=await import("../src/verification-context.js");
 const call={id:"two-times",chat_id:123,receiver_id:citySofiaId,call_type:"outgoing",status:"active",started_at:new Date().toISOString()};
 const source="Вчера я сидела дома с книгой.";
 const character={id:citySofiaId,name:"София",age:28,backstory:"Раньше много читала дома. ".repeat(800)};
 const {phone,tables,ctx,requests}=makeHarness({calls:[call],story:null,characters:[character],
  getPhoneLocation:async()=>({kind:"public",id:"restaurant"}),
  getSavedStoryEvidence:async()=>source+" Читала весь вечер.".repeat(60),
  providerReplies:[source+" Сижу дома."],
 });
 assert.equal(await phone.runMiniMessage(ctx,call.id,"Помнишь, что ты делала с книгой?",null),true);
 assert.equal(tables.call_messages.at(-1).content,source+" Я сейчас в ресторане.");
 for(const model of ["qwen/qwen3.8-27b","openai/gpt-oss-20b"]){
  const request=requests.find(r=>r.model===model);
  const clipped=limitProviderMessages(request.messages,getProviderContextLimit(model),{
   systemBudgetChars:getProviderSystemContextLimit(model)??undefined,
  });
  assert.match(clipped[model.startsWith("qwen/")?0:1].content.slice(0,600),/ТВОЁ МЕСТО СЕЙЧАС: Ресторан/iu);
  assert.ok(clipped.at(-1).content.includes(source));
 }
});


test("City contact can start a new call after completion on another worker",async()=>{
  const {phone,ctx,tables,replies,sentMessages}=makeHarness({story:null});
  const reasons=[];
  const place=()=>phone.runMiniAction(ctx,"start","char-1",()=>true,reason=>reasons.push(reason));
  assert.equal(await place(),true);
  const old=tables.calls[0];
  const oldGreeting=tables.call_messages[0].content;
  old.status="completed";
  old.ended_at=new Date().toISOString();
  assert.equal(await place(),true);
  assert.equal(tables.calls.length,2);
  assert.equal(tables.calls[0].status,"completed");
  assert.equal(tables.call_messages[0].content,oldGreeting);
  assert.equal(tables.calls[1].status,"active");
  assert.equal(await place(),false);
  assert.deepEqual(reasons,["call_active"]);
  assert.deepEqual(replies,[]);
  assert.deepEqual(sentMessages,[]);
});

test("City outgoing call explains a scene reply in progress without starting a call",async()=>{
  const {phone,ctx,tables}=makeHarness({story:null});
  const reasons=[];
  assert.equal(await phone.runMiniAction(ctx,"start","char-1",()=>"story_reply_pending",r=>reasons.push(r)),false);
  assert.deepEqual(reasons,["story_reply_pending"]);
  assert.equal(tables.calls.length,0);
});

test("City phone retains Sofia's emotional register on a strong cue, without forcing a routine expletive",async()=>{
  const sofia={id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:27};
  const turn=(content)=>({speaker_type:"user",content});
  const cue=turn("Не поверишь! У нас получилось!");
  const reply="Блин, как я рада за нас!";
  assert.match(buildSofiaPhoneTurnRegister(sofia,[cue]),/восторг/u);
  assert.equal(keepSofiaPhoneEmotionalRegister(sofia,[cue],reply),"Блядь, как я рада за нас!");
  for(const sample of [[],[turn("Как ты?")],[turn("Он сказал «не поверишь»")],[turn("Без мата"),cue],[cue,{speaker_type:"character",content:"Блядь, я рада!"}]]){
    assert.equal(keepSofiaPhoneEmotionalRegister(sofia,sample,reply),reply);
  }
  assert.equal(keepSofiaPhoneEmotionalRegister(sofia,[cue],"Я рада за нас."),"Я рада за нас.");
  assert.equal(keepSofiaPhoneEmotionalRegister({...sofia,id:"different"},[cue],reply),reply);
  const h=makeHarness({story:null,characters:[sofia],providerReplies:["Привет!",reply]});
  assert.equal(await h.phone.runMiniAction(h.ctx,"start",sofia.id),true);
  const call=h.tables.calls[0];
  assert.ok(await h.phone.runMiniMessage(h.ctx,call.id,cue.content,h.tables.call_messages.at(-1).id));
  assert.equal(h.tables.call_messages.at(-1).content,"Блядь, как я рада за нас!");
  assert.ok(h.requests.some(request=>request.messages.at(-1).content.includes("тепло относится к Максу")));
});

const sofiaRepeatFixture = { id:"sofia-test", name:"София", age:23 };
const phoneDayClock = day => ({revision:0,rate:12,paused:true,realAnchorMs:Date.now(),cityAnchorMs:Date.parse(day)});
const firstPhoneTurn = h => h.tables.call_messages.at(-1)?.content;

test("Sofia greets once in ten calls on the same City day, across phone process restart and player accounts", async () => {
  let day = "2030-01-03T22:00:00Z";
  const sharedTables = {calls:[],call_messages:[],messages:[]};
  const options = {characters:[sofiaRepeatFixture],sharedTables,getCallCityClock:async()=>phoneDayClock(day),normalizeChatId:()=>"shared-max",story:null};
  let h = makeHarness(options);
  const openings = [];
  for(let i=0;i<10;i++){
    if(i===5)h=makeHarness({...options,chatId:456});
    assert.equal(await h.phone.runMiniAction(h.ctx,"start",sofiaRepeatFixture.id),true);
    openings.push(firstPhoneTurn(h));
    assert.equal(await h.phone.runMiniAction(h.ctx,"hangup",sharedTables.calls.at(-1).id),true);
  }
  assert.match(openings[0],/^Привет/u);
  assert.equal(new Set(openings).size,10);
  assert.ok(openings.slice(1).every(text=>!/(?:привет|здравствуй|добрый день|алло)/iu.test(text)));
  day = "2030-01-04T00:01:00Z";
  assert.equal(await h.phone.runMiniAction(h.ctx,"start",sofiaRepeatFixture.id),true);
  assert.match(firstPhoneTurn(h),/^Привет/u);
});

test("Sofia does not count a missed call or an interrupted opening, and preserves callback reason", async () => {
  const day = "2030-01-03";
  const getCallCityClock = async()=>phoneDayClock(day+"T12:00Z");
  const missed = {id:"missed-call",chat_id:123,caller_id:sofiaRepeatFixture.id,call_type:"incoming",status:"missed",
    started_at:new Date(Date.now()-10_000).toISOString(),context:"Обсудить расписание фонда"};
  const unfinished = {id:"unfinished",chat_id:123,receiver_id:sofiaRepeatFixture.id,call_type:"outgoing",status:"completed",
    started_at:missed.started_at,context:"[city-phone-day:"+day+"]"};
  const h=makeHarness({characters:[sofiaRepeatFixture],calls:[missed,unfinished],story:null,getCallCityClock});
  assert.equal(await h.phone.runMiniAction(h.ctx,"start",sofiaRepeatFixture.id),true);
  assert.match(firstPhoneTurn(h),/^Привет/u);
  assert.equal(await h.phone.runMiniAction(h.ctx,"hangup",h.tables.calls.at(-1).id),true);
  assert.equal(await h.phone.runMiniAction(h.ctx,"callback",missed.id),true);
  assert.match(firstPhoneTurn(h),/спасибо, что перезвонил.*расписание фонда/iu);
  assert.doesNotMatch(firstPhoneTurn(h),/city-phone-day/u);
});

test("restoring an already-connected same-day Sofia call keeps a natural opening after an interrupted save", async () => {
  const options={characters:[sofiaRepeatFixture],story:null,getCallCityClock:async()=>phoneDayClock("2030-01-03T10:00Z")};
  const first=makeHarness(options);
  assert.equal(await first.phone.runMiniAction(first.ctx,"start",sofiaRepeatFixture.id),true);
  assert.equal(await first.phone.runMiniAction(first.ctx,"hangup",first.tables.calls.at(-1).id),true);
  const interrupted=makeHarness({...options,sharedTables:first.tables,failOpeningWrite:true});
  await assert.rejects(interrupted.phone.runMiniAction(interrupted.ctx,"start",sofiaRepeatFixture.id),/opening write interrupted/u);
  const currentId=first.tables.calls.at(-1).id;
  const restarted=makeHarness({...options,sharedTables:first.tables});
  assert.equal(await restarted.phone.recoverActiveGreeting(123,currentId),true);
  assert.equal(firstPhoneTurn(restarted),"Да, Макс?");
  assert.equal(await restarted.phone.recoverActiveGreeting(123,currentId),false);
});

test("Sofia's accepted incoming call counts on the City day it was answered", async () => {
  const h=makeHarness({characters:[sofiaRepeatFixture],story:null,getCallCityClock:async()=>phoneDayClock("2030-01-03T00:01Z"),
    calls:[{id:"sofia-ringing",chat_id:123,caller_id:sofiaRepeatFixture.id,call_type:"incoming",status:"ringing",
      started_at:new Date().toISOString(),context:"Обсудить расписание фонда"}]});
  assert.equal(await h.phone.runMiniAction(h.ctx,"accept","sofia-ringing"),true);
  assert.match(h.tables.calls[0].context,/\[city-phone-day:2030-01-03\]/u);
  assert.equal(await h.phone.runMiniAction(h.ctx,"hangup","sofia-ringing"),true);
  assert.equal(await h.phone.runMiniAction(h.ctx,"start",sofiaRepeatFixture.id),true);
  assert.equal(firstPhoneTurn(h),"Да, Макс?");
});

test("a persisted Sofia incoming call with another caller heading gets a neutral greeting, never the foreign script",async()=>{
 const character={id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:28};
 const id="13dd745e-cc76-44e1-b575-276e66e68c1f";
 const context="[sofia_city_update:"+id+"]\nАртём звонит Максу: «Привет, как дела?»";
 const {phone,tables,ctx,requests}=makeHarness({characters:[character],story:null,providerFails:true,calls:[{
  id,chat_id:123,caller_id:character.id,receiver_id:null,call_type:"incoming",status:"ringing",started_at:new Date().toISOString(),context
 }]});
 assert.equal(containsForbiddenPhoneFormat("Артём звонит Максу: Привет"),true);
 assert.equal(await phone.runMiniAction(ctx,"accept",id),true);
 assert.equal(tables.call_messages.length,1);
 assert.equal(tables.call_messages[0].character_id,character.id);
 assert.equal(tables.call_messages[0].content,"Привет, Макс. Удобно сейчас говорить?");
 assert.doesNotMatch(tables.calls[0].context,/Артём звонит/);
 assert.equal(requests.length,0);
});
