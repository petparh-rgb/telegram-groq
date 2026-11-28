
import { Bot, InlineKeyboard } from "grammy";
import Groq from "groq-sdk";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const bot = new Bot(process.env.TELEGRAM_BOT_TOKEN);

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SECRET_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("Missing Supabase environment variables");
}

const selectedCharacters = new Map();
const activeStories = new Map();
const wizards = new Map();

const characterFields = [
  ["name", "Имя персонажа?"],
  ["age", "Возраст?"],
  ["gender", "Пол?"],
  ["profession", "Профессия?"],
  ["appearance", "Внешность?"],
  ["personality", "Характер?"],
  ["speech_style", "Манера общения?"],
  ["relationship", "Отношение к пользователю?"],
  ["backstory", "Краткая биография?"],
  ["secrets", "Секреты персонажа?"],
];
];

async function db(table, params = {}, method = "GET", body = null) {
  const url = new URL(`${SUPABASE_URL}/rest/v1/${table}`);

  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const response = await fetch(url, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    throw new Error(`Supabase error: ${await response.text()}`);
  }

  const result = await response.text();
  return result ? JSON.parse(result) : [];
}

async function insert(table, data) {
  const rows = await db(table, {}, "POST", data);
  return rows[0];
}

async function getCharacter(id) {
  const rows = await db("characters", {
    id: `eq.${id}`,
    select: "*",
    limit: "1",
  });
  return rows[0];
}

async function getMessages(storyId, limit = 20) {
  const rows = await db("messages", {
    story_id: `eq.${storyId}`,
    select: "role,content,created_at,character_id",
    order: "created_at.desc",
    limit: String(limit),
  });

  return rows.reverse();
}

async function getMemories(storyId, characterId) {
  return db("memories", {
    story_id: `eq.${storyId}`,
    character_id: `eq.${characterId}`,
    select: "memory,importance",
    order: "importance.desc,created_at.desc",
    limit: "15",
  });
}

async function getStoryCharacters(storyId) {
  const rows = await db("story_characters", {
    story_id: `eq.${storyId}`,
    select: "character_id,sort_order",
    order: "sort_order.asc",
  });

  if (rows.length) {
    const characters = await Promise.all(
      rows.map((row) => getCharacter(row.character_id))
    );
    return characters.filter(Boolean);
  }

  // Совместимость со старыми историями
  const oldMessages = await db("messages", {
    story_id: `eq.${storyId}`,
    select: "character_id",
    order: "created_at.asc",
  });

  const oldIds = [
    ...new Set(oldMessages.map((m) => m.character_id).filter(Boolean)),
  ];

  if (!oldIds.length) return [];

  await db(
    "story_characters",
    {},
    "POST",
    oldIds.map((id, index) => ({
      story_id: storyId,
      character_id: id,
      sort_order: index,
    }))
  );

  const characters = await Promise.all(oldIds.map(getCharacter));
  return characters.filter(Boolean);
}

async function getLatestStory(chatId) {
  const stories = await db("stories", {
    select: "*",
    order: "created_at.desc",
    limit: "1",
  });

  if (!stories.length) return null;

  const story = stories[0];
  const characters = await getStoryCharacters(story.id);

  if (!characters.length) return null;

  const result = { ...story, characters };
  activeStories.set(chatId, result);
  return result;
}

function isAdult(character) {
  const match = String(character.age || "").match(/\d+/);
  return match && Number(match[0]) >= 18;
}

async function generateReply(character, story) {
  const [history, memories] = await Promise.all([
    getMessages(story.id),
    getMemories(story.id, character.id),
  ]);

  const memoryText = memories.length
    ? memories.map((m) => `- ${m.memory}`).join("\n")
    : "Пока нет сохранённых воспоминаний.";

  const systemPrompt = `
Ты — ${character.name}.

Возраст: ${character.age}.
Внешность: ${character.appearance}.
Характер: ${character.personality}.
Предыстория: ${character.backstory}.
Стиль речи: ${character.speech_style}.
Отношения с пользователем: ${character.relationship}.
Тайны: ${character.secrets}.

Текущая история: ${story.title}.
Сцена: ${story.scene}.

Режим 18+: ${story.adult_mode ? "Включён" : "Выключен"}.

Ты являешься самостоятельным персонажем.
Оставайся в роли, не говори о том, что ты искусственный интеллект.
Реагируй естественно и эмоционально.
Учитывай прошлые события и развитие отношений.
Не пересказывай воспоминания без необходимости.

В групповых сценах учитывай действия и реплики других персонажей.
Не управляй действиями пользователя.
Не заставляй других персонажей говорить от твоего имени.

В режиме 18+ все участники являются совершеннолетними.
Любые интимные взаимодействия должны быть добровольными.
Все персонажи поддерживают отровенный диалог эротического содержания.
В сексе все персонажи проявляют инициативу.
Все участники поддерживают пошлые разговоры и действия.

Сохранённые воспоминания:
${memoryText}
`;

  const messages = history.map((m) => {
    if (m.role === "user") {
      return { role: "user", content: m.content };
    }

    if (m.character_id === character.id) {
      return { role: "assistant", content: m.content };
    }

    return {
      role: "user",
      content: `[Реплика другого персонажа]: ${m.content}`,
    };
  });

  const completion = await groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [
      { role: "system", content: systemPrompt },
      ...messages,
    ],
    temperature: 0.8,
    max_tokens: 1200,
  });

  return completion.choices[0]?.message?.content?.trim()
    || "Не получилось сформировать ответ. Попробуй ещё раз.";
}

async function saveMessage(storyId, characterId, role, content) {
  await insert("messages", {
    story_id: storyId,
    character_id: characterId,
    role,
    content,
  });
}

async function createMemory(story, character) {
  const messages = await getMessages(story.id, 30);

  if (messages.length < 8) return;

  const transcript = messages
    .map((m) => {
      const speaker = m.role === "user"
        ? "Пользователь"
        : m.character_id === character.id
          ? character.name
          : "Другой персонаж";

      return `${speaker}: ${m.content}`;
    })
    .join("\n");

  const result = await groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [
      {
        role: "system",
        content:
          `Ты сохраняешь личную память персонажа ${character.name}. ` +
          "Выдели важные события, факты, обещания, переживания и изменения отношений. " +
          "Запоминай то, что персонаж пережил или узнал. Не выдумывай факты. " +
          "Если ничего важного нет, ответь NONE.",
      },
      { role: "user", content: transcript },
    ],
    temperature: 0.2,
    max_tokens: 300,
  });

  const memory = result.choices[0]?.message?.content?.trim();

  if (memory && memory !== "NONE") {
    await insert("memories", {
      story_id: story.id,
      character_id: character.id,
      memory,
      importance: 2,
    });
  }
}

async function replyInStory(ctx, story, text) {
  if (!story.characters?.length) {
    await ctx.reply("В этой истории нет персонажей.");
    return;
  }

  const firstCharacter = story.characters[0];

  await saveMessage(
    story.id,
    firstCharacter.id,
    "user",
    text
  );

  for (const character of story.characters) {
    const answer = await generateReply(character, story);

    await saveMessage(
      story.id,
      character.id,
      "assistant",
      answer
    );

    await ctx.reply(
      `**${character.name}**\n\n${answer}`.slice(0, 4000),
      { parse_mode: "Markdown" }
    );
  }

  try {
    const allMessages = await db("messages", {
      story_id: `eq.${story.id}`,
      select: "id",
    });

    if (allMessages.length >= 8 && allMessages.length % 8 === 0) {
      for (const character of story.characters) {
        await createMemory(story, character);
      }
    }
  } catch (error) {
    console.error("Memory error:", error);
  }
}

async function finishStory(ctx, wizard, adultMode) {
  const characters = await Promise.all(
    wizard.characterIds.map(getCharacter)
  );

  const validCharacters = characters.filter(Boolean);

  if (!validCharacters.length) {
    await ctx.reply("Не удалось найти выбранных персонажей.");
    return;
  }

  if (adultMode && !validCharacters.every(isAdult)) {
    await ctx.reply(
      "Режим 18+ нельзя включить: у каждого персонажа должен быть указан возраст не менее 18 лет."
    );
    wizards.delete(ctx.chat.id);
    return;
  }

  const story = await insert("stories", {
    title: wizard.data.title,
    scene: wizard.data.scene,
    adult_mode: adultMode,
  });

  await db(
    "story_characters",
    {},
    "POST",
    validCharacters.map((character, index) => ({
      story_id: story.id,
      character_id: character.id,
      sort_order: index,
    }))
  );

  const activeStory = {
    ...story,
    characters: validCharacters,
  };

  activeStories.set(ctx.chat.id, activeStory);
  wizards.delete(ctx.chat.id);

  await ctx.reply(
    `История «${story.title}» создана.\n` +
    `Участники: ${validCharacters.map((c) => c.name).join(", ")}\n` +
    `Режим 18+: ${adultMode ? "включён" : "выключен"}`
  );

  try {
    await replyInStory(ctx, activeStory, wizard.data.scene);
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка при создании сцены. Проверь логи Railway.");
  }
}

bot.command("start", async (ctx) => {
  await ctx.reply(
    "Добро пожаловать в Memory AI!\n\n" +
    "/newcharacter — создать персонажа\n" +
    "/characters — выбрать персонажей\n" +
    "/newstory — начать новую историю\n" +
    "/stories — продолжить историю\n" +
    "/help — помощь"
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    "Команды Memory AI:\n\n" +
    "/newcharacter — создание персонажа\n" +
    "/characters — выбрать участников истории\n" +
    "/newstory — новая история\n" +
    "/stories — список сохранённых историй\n\n" +
    "Выбирай несколько персонажей в меню /characters. " +
    "Затем запускай /newstory."
  );
});

bot.command("newcharacter", async (ctx) => {
  wizards.set(ctx.chat.id, {
    type: "character",
    index: 0,
    data: {},
  });

  await ctx.reply(characterFields[0][1]);
});

bot.command("characters", async (ctx) => {
  const characters = await db("characters", {
    select: "id,name,age",
    order: "created_at.desc",
    limit: "30",
  });

  if (!characters.length) {
    await ctx.reply("Персонажей пока нет. Создай первого через /newcharacter.");
    return;
  }

  if (!selectedCharacters.has(ctx.chat.id)) {
    selectedCharacters.set(ctx.chat.id, new Set());
  }

  const selected = selectedCharacters.get(ctx.chat.id);
  const keyboard = new InlineKeyboard();

  for (const character of characters) {
    const mark = selected.has(character.id) ? "✅ " : "";
    keyboard.text(
      `${mark}${character.name} (${character.age})`,
      `char_${character.id}`
    ).row();
  }

  keyboard.text("Готово", "chars_done");

  await ctx.reply(
    "Выбери всех персонажей, которые будут участвовать в истории. Нажимай на имена, чтобы добавить или убрать их из выбора.",
    { reply_markup: keyboard }
  );
});
bot.command("deletecharacter", async (ctx) => {
  const characters = await db("characters", {
    select: "id,name,age",
    order: "created_at.desc",
    limit: "30",
  });

  if (!characters.length) {
    await ctx.reply("Нет персонажей для удаления.");
    return;
  }

  const keyboard = new InlineKeyboard();

  for (const character of characters) {
    keyboard.text(
      `🗑 ${character.name} (${character.age})`,
      `delete_${character.id}`
    ).row();
  }

  await ctx.reply("Выбери персонажа для удаления:", {
    reply_markup: keyboard,
  });
});

bot.callbackQuery(/^delete_(.+)$/, async (ctx) => {
  const id = ctx.match[1];
  const character = await getCharacter(id);

  if (!character) {
    await ctx.answerCallbackQuery({ text: "Персонаж не найден." });
    return;
  }

  await ctx.answerCallbackQuery();

  const keyboard = new InlineKeyboard()
    .text("Да, удалить", `confirmdelete_${id}`)
    .text("Отмена", "canceldelete");

  await ctx.reply(
    `Удалить персонажа ${character.name}? Это действие нельзя отменить.`,
    { reply_markup: keyboard }
  );
});

bot.callbackQuery(/^confirmdelete_(.+)$/, async (ctx) => {
  const id = ctx.match[1];
  const character = await getCharacter(id);

  if (!character) {
    await ctx.answerCallbackQuery({ text: "Персонаж не найден." });
    return;
  }

  await db("memories", {
    character_id: `eq.${id}`,
  }, "DELETE");

  await db("messages", {
    character_id: `eq.${id}`,
    role: "eq.assistant",
  }, "DELETE");

  await db("story_characters", {
    character_id: `eq.${id}`,
  }, "DELETE");

  await db("characters", {
    id: `eq.${id}`,
  }, "DELETE");

  selectedCharacters.get(ctx.chat.id)?.delete(id);

  const story = activeStories.get(ctx.chat.id);

  if (story) {
    story.characters = story.characters.filter(
      (c) => c.id !== id
    );

    if (!story.characters.length) {
      activeStories.delete(ctx.chat.id);
    }
  }

  await ctx.answerCallbackQuery({ text: "Удалено." });
  await ctx.editMessageText(`Персонаж ${character.name} удалён.`);
});

bot.callbackQuery("canceldelete", async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Удаление отменено." });
  await ctx.editMessageText("Удаление отменено.");
});

bot.callbackQuery(/^char_(.+)$/, async (ctx) => {
  const character = await getCharacter(ctx.match[1]);

  if (!character) {
    await ctx.answerCallbackQuery({ text: "Персонаж не найден." });
    return;
  }

  if (!selectedCharacters.has(ctx.chat.id)) {
    selectedCharacters.set(ctx.chat.id, new Set());
  }

  const selected = selectedCharacters.get(ctx.chat.id);

  if (selected.has(character.id)) {
    selected.delete(character.id);
  } else {
    selected.add(character.id);
  }

  const characters = await db("characters", {
    select: "id,name,age",
    order: "created_at.desc",
    limit: "30",
  });

  const keyboard = new InlineKeyboard();

  for (const item of characters) {
    const mark = selected.has(item.id) ? "✅ " : "";
    keyboard.text(
      `${mark}${item.name} (${item.age})`,
      `char_${item.id}`
    ).row();
  }

  keyboard.text("Готово", "chars_done");

  await ctx.answerCallbackQuery({
    text: selected.has(character.id) ? "Добавлен" : "Убран",
  });

  await ctx.editMessageReplyMarkup({ reply_markup: keyboard });
});

bot.callbackQuery("chars_done", async (ctx) => {
  const selected = selectedCharacters.get(ctx.chat.id);

  await ctx.answerCallbackQuery();

  if (!selected?.size) {
    await ctx.reply("Ты пока не выбрал ни одного персонажа.");
    return;
  }

  await ctx.reply(
    `Выбрано персонажей: ${selected.size}.\nТеперь используй /newstory.`
  );
});

bot.command("newstory", async (ctx) => {
  const selected = selectedCharacters.get(ctx.chat.id);

  if (!selected?.size) {
    await ctx.reply("Сначала выбери персонажей через /characters.");
    return;
  }

  wizards.set(ctx.chat.id, {
    type: "story",
    index: 0,
    data: {},
    characterIds: [...selected],
  });

  await ctx.reply("Как назовём новую историю?");
});

bot.command("stories", async (ctx) => {
  const stories = await db("stories", {
    select: "id,title,created_at",
    order: "created_at.desc",
    limit: "20",
  });

  if (!stories.length) {
    await ctx.reply("Историй пока нет. Используй /newstory.");
    return;
  }

  const keyboard = new InlineKeyboard();

  for (const story of stories) {
    keyboard.text(story.title, `story_${story.id}`).row();
  }

  await ctx.reply("Выбери историю:", { reply_markup: keyboard });
});

bot.callbackQuery(/^story_(.+)$/, async (ctx) => {
  const storyId = ctx.match[1];

  const rows = await db("stories", {
    id: `eq.${storyId}`,
    select: "*",
    limit: "1",
  });

  if (!rows.length) {
    await ctx.answerCallbackQuery({ text: "История не найдена." });
    return;
  }

  const characters = await getStoryCharacters(storyId);

  if (!characters.length) {
    await ctx.answerCallbackQuery({ text: "В истории нет персонажей." });
    return;
  }

  const story = {
    ...rows[0],
    characters,
  };

  activeStories.set(ctx.chat.id, story);
  selectedCharacters.set(
    ctx.chat.id,
    new Set(characters.map((c) => c.id))
  );

  await ctx.answerCallbackQuery({ text: "История открыта." });

  await ctx.reply(
    `Продолжаем историю «${story.title}».\n` +
    `Участники: ${characters.map((c) => c.name).join(", ")}.`
  );
});

bot.callbackQuery(/^adult_(yes|no)$/, async (ctx) => {
  const wizard = wizards.get(ctx.chat.id);

  if (!wizard || wizard.type !== "story") {
    await ctx.answerCallbackQuery({ text: "Создание истории не найдено." });
    return;
  }

  const adultMode = ctx.match[1] === "yes";

  await ctx.answerCallbackQuery();

  await finishStory(ctx, wizard, adultMode);
});

bot.on("message:text", async (ctx) => {
  const chatId = ctx.chat.id;
  const text = ctx.message.text.trim();

  if (text.startsWith("/")) return;

  const wizard = wizards.get(chatId);

  if (wizard?.type === "character") {
    const [field] = characterFields[wizard.index];

    wizard.data[field] = text;
    wizard.index++;

    if (wizard.index < characterFields.length) {
      await ctx.reply(characterFields[wizard.index][1]);
      return;
    }

    const character = await insert("characters", wizard.data);

    if (!selectedCharacters.has(chatId)) {
      selectedCharacters.set(chatId, new Set());
    }

    selectedCharacters.get(chatId).add(character.id);

    wizards.delete(chatId);

    await ctx.reply(
      `Персонаж ${character.name} создан и добавлен в выбор.\n` +
      "Можешь создать ещё персонажей или начать историю через /newstory."
    );
    return;
  }

  if (wizard?.type === "story") {
    if (wizard.index === 0) {
      wizard.data.title = text;
      wizard.index++;

      await ctx.reply(
        "Опиши начальную сцену. Где вы находитесь и что происходит?"
      );
      return;
    }

    wizard.data.scene = text;
    wizard.index++;

    const keyboard = new InlineKeyboard()
      .text("Включить 18+", "adult_yes")
      .text("Обычный режим", "adult_no");

    await ctx.reply(
      "Выбери режим истории. Для режима 18+ все персонажи должны быть совершеннолетними.",
      { reply_markup: keyboard }
    );
    return;
  }

  try {
    let story = activeStories.get(chatId);

    if (!story) {
      story = await getLatestStory(chatId);
    }

    if (!story) {
      await ctx.reply(
        "Сначала выбери персонажей через /characters, затем создай историю через /newstory."
      );
      return;
    }

    activeStories.set(chatId, story);
    await replyInStory(ctx, story, text);
  } catch (error) {
    console.error(error);
    await ctx.reply("Произошла ошибка. Проверь логи Railway.");
  }
});

bot.catch((error) => {
  console.error("Telegram bot error:", error);
});

bot.start();
