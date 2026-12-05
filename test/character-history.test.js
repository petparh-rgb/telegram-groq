import test from "node:test";
import assert from "node:assert/strict";
import { filterCharacterVisibleHistory } from "../src/character-history.js";

test("keeps only user turns and character replies from turns the character participated in", () => {
  const rows = [
    { role: "user", telegram_chat_id: "chat-a", telegram_message_id: 10, turn_responder_ids: ["sofia", "anna"], content: "Вопрос обоим." },
    { role: "assistant", character_id: "anna", reply_to_telegram_chat_id: "chat-a", reply_to_telegram_message_id: 10, content: "Анна отвечает." },
    { role: "assistant", character_id: "sofia", reply_to_telegram_chat_id: "chat-a", reply_to_telegram_message_id: 10, content: "София отвечает." },
    { role: "user", telegram_chat_id: "chat-a", telegram_message_id: 11, turn_responder_ids: ["anna"], content: "Личный вопрос Анне." },
    { role: "assistant", character_id: "anna", reply_to_telegram_chat_id: "chat-a", reply_to_telegram_message_id: 11, content: "Анна отвечает лично." },
    { role: "user", telegram_chat_id: "chat-a", telegram_message_id: 12, turn_responder_ids: ["sofia"], content: "Вопрос Софии." },
    { role: "assistant", character_id: "sofia", reply_to_telegram_chat_id: "chat-a", reply_to_telegram_message_id: 12, content: "София отвечает снова." },
  ];

  const visible = filterCharacterVisibleHistory(rows, "sofia", 30);
  assert.deepEqual(visible.map((row) => row.content), [
    "Вопрос обоим.",
    "Анна отвечает.",
    "София отвечает.",
    "Вопрос Софии.",
    "София отвечает снова.",
  ]);
  assert.doesNotMatch(visible.map((row) => row.content).join("\n"), /Личный вопрос Анне|лично/u);
});

test("legacy turns without responder metadata remain visible only to their own character", () => {
  const rows = [
    { role: "user", telegram_message_id: 20, content: "Старый общий вопрос." },
    { role: "assistant", character_id: "anna", reply_to_telegram_message_id: 20, content: "Старая реплика Анны." },
    { role: "assistant", character_id: "sofia", reply_to_telegram_message_id: 20, content: "Старая реплика Софии." },
  ];

  const visible = filterCharacterVisibleHistory(rows, "sofia");
  assert.deepEqual(visible.map((row) => row.content), ["Старый общий вопрос.", "Старая реплика Анны.", "Старая реплика Софии."]);
});

test("returns no history for an empty character ID and applies the requested limit", () => {
  const rows = Array.from({ length: 5 }, (_, index) => ({
    role: "assistant",
    character_id: "sofia",
    content: "Ответ " + index,
  }));
  assert.deepEqual(filterCharacterVisibleHistory(rows, ""), []);
  assert.deepEqual(filterCharacterVisibleHistory(rows, "sofia", 2).map((row) => row.content), ["Ответ 3", "Ответ 4"]);
});


test("does not mix identical Telegram message IDs from the two shared-world accounts", () => {
  const rows = [
    { role: "user", telegram_chat_id: "chat-a", telegram_message_id: 44, turn_responder_ids: ["sofia"], content: "Вопрос Софии из первого чата." },
    { role: "assistant", character_id: "sofia", reply_to_telegram_chat_id: "chat-a", reply_to_telegram_message_id: 44, content: "Ответ Софии." },
    { role: "user", telegram_chat_id: "chat-b", telegram_message_id: 44, turn_responder_ids: ["anna"], content: "Личный вопрос Анне из второго чата." },
    { role: "assistant", character_id: "anna", reply_to_telegram_chat_id: "chat-b", reply_to_telegram_message_id: 44, content: "Личный ответ Анны." },
  ];

  const visible = filterCharacterVisibleHistory(rows, "sofia");
  assert.deepEqual(visible.map((row) => row.content), ["Вопрос Софии из первого чата.", "Ответ Софии."]);
});
