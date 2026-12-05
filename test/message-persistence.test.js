import test from "node:test";
import assert from "node:assert/strict";
import { createMessagePersistence } from "../src/message-persistence.js";

function createMemoryDb() {
  const rows = [];
  let nextId = 1;
  const db = async (table, params = {}, method = "GET", body) => {
    assert.equal(table, "messages");
    if (method === "POST") {
      const duplicate = rows.find((row) =>
        (body.telegram_message_id && row.story_id === body.story_id
          && row.telegram_chat_id === body.telegram_chat_id
          && row.telegram_message_id === body.telegram_message_id)
        || (body.reply_to_telegram_message_id && row.story_id === body.story_id
          && row.character_id === body.character_id
          && row.reply_to_telegram_chat_id === body.reply_to_telegram_chat_id
          && row.reply_to_telegram_message_id === body.reply_to_telegram_message_id)
      );
      if (duplicate) {
        const error = new Error("duplicate key value violates unique constraint");
        error.code = "23505";
        throw error;
      }
      const row = { id: String(nextId++), created_at: new Date().toISOString(), ...body };
      rows.push(row);
      return [row];
    }
    if (method === "PATCH") {
      const id = params.id?.replace("eq.", "");
      const row = rows.find((item) => item.id === id);
      if (row) Object.assign(row, body);
      return row ? [row] : [];
    }
    const matches = rows.filter((row) =>
      Object.entries(params).every(([key, value]) => {
        if (["select", "order", "limit"].includes(key)) return true;
        if (key === "story_id" || key === "character_id" || key === "role"
          || key === "telegram_chat_id" || key === "telegram_message_id"
          || key === "reply_to_telegram_chat_id" || key === "reply_to_telegram_message_id") {
          return String(row[key]) === String(value).replace(/^eq\./, "");
        }
        return true;
      })
    );
    return matches.slice(0, Number(params.limit || 100));
  };
  return { db, rows };
}

test("reprocessing the same Telegram user message returns the original row", async () => {
  const { db, rows } = createMemoryDb();
  const persistence = createMessagePersistence(db);
  const first = await persistence.saveMessage("story-1", null, "user", "Привет", {
    telegramChatId: "965384840",
    telegramMessageId: 77,
  });
  const second = await persistence.saveMessage("story-1", null, "user", "Привет", {
    telegramChatId: "965384840",
    telegramMessageId: 77,
  });

  assert.equal(first.id, second.id);
  assert.equal(rows.length, 1);
});

test("assistant reply is unique per story, character, and Telegram turn", async () => {
  const { db, rows } = createMemoryDb();
  const persistence = createMessagePersistence(db);
  const first = await persistence.saveMessage("story-1", "sofia", "assistant", "Ответ", {
    replyToTelegramChatId: "965384840",
    replyToTelegramMessageId: 77,
  });
  const second = await persistence.saveMessage("story-1", "sofia", "assistant", "Другой ответ", {
    replyToTelegramChatId: "965384840",
    replyToTelegramMessageId: 77,
  });

  assert.equal(first.id, second.id);
  assert.equal(second.content, "Ответ");
  assert.equal(rows.length, 1);
});

test("turn replies can be resumed and marked delivered/processed", async () => {
  const { db, rows } = createMemoryDb();
  const persistence = createMessagePersistence(db);
  const user = await persistence.saveMessage("story-1", null, "user", "Привет", {
    telegramChatId: "965384840",
    telegramMessageId: 77,
  });
  const reply = await persistence.saveMessage("story-1", "sofia", "assistant", "Ответ", {
    replyToTelegramChatId: "965384840",
    replyToTelegramMessageId: 77,
  });

  assert.equal((await persistence.getTurnReplies("story-1", "965384840", 77)).length, 1);
  await persistence.setTurnResponders(user.id, ["sofia", "anna"], "group");
  await persistence.markDelivered(reply.id);
  await persistence.markProcessed(user.id);

  assert.ok(rows.find((row) => row.id === reply.id).delivered_at);
  assert.ok(rows.find((row) => row.id === user.id).processed_at);
  assert.deepEqual(rows.find((row) => row.id === user.id).turn_responder_ids, ["sofia", "anna"]);
  assert.equal(rows.find((row) => row.id === user.id).turn_generation_mode, "group");
});


test("identical Telegram message IDs from the two owner accounts remain separate turns", async () => {
  const { db, rows } = createMemoryDb();
  const persistence = createMessagePersistence(db);
  const first = await persistence.saveMessage("shared-story", null, "user", "Первый аккаунт", {
    telegramChatId: "965384840",
    telegramMessageId: 91,
  });
  const second = await persistence.saveMessage("shared-story", null, "user", "Второй аккаунт", {
    telegramChatId: "8881644748",
    telegramMessageId: 91,
  });

  assert.notEqual(first.id, second.id);
  assert.equal(rows.length, 2);
});


test("assistant reply keys also distinguish the two owner accounts", async () => {
  const { db, rows } = createMemoryDb();
  const persistence = createMessagePersistence(db);
  const first = await persistence.saveMessage("shared-story", "sofia", "assistant", "Ответ первому", {
    replyToTelegramChatId: "965384840",
    replyToTelegramMessageId: 92,
  });
  const second = await persistence.saveMessage("shared-story", "sofia", "assistant", "Ответ второму", {
    replyToTelegramChatId: "8881644748",
    replyToTelegramMessageId: 92,
  });

  assert.notEqual(first.id, second.id);
  assert.equal(rows.length, 2);
});


test("delivery and processed markers fail when Supabase confirms no updated message row", async () => {
  const persistence = createMessagePersistence(async (_table, _params, method) => {
    return method === "PATCH" ? [] : [];
  });
  await assert.rejects(persistence.markDelivered("missing"), /not confirmed/);
  await assert.rejects(persistence.markProcessed("missing"), /not confirmed/);
});


test("turn responder metadata fails closed when Supabase confirms no updated row", async () => {
  const persistence = createMessagePersistence(async (_table, _params, method) => {
    return method === "PATCH" ? [] : [];
  });
  await assert.rejects(
    persistence.setTurnResponders("missing", ["sofia"], "group"),
    /Turn responder metadata update was not confirmed/
  );
});
