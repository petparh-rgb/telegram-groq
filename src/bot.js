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
  ["name", "Как зовут персонажа?"],
  ["age", "Сколько ему лет?"],
  ["appearance", "Опиши внешность."],
  ["personality", "Опиши характер."],
  ["backstory", "Расскажи его предысторию."],
  ["speech_style", "Как он разговаривает?"],
  ["relationship", "Кем он приходится тебе?"],
  ["secrets", "Есть ли у него тайны?"],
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

  const text = await response.text();
  return text ? JSON.parse(text) : [];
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

async function getMessages(storyId, limit = 12) {
  const rows = await db("messages", {
    story_id: `eq.${storyId}`,
    select: "role,content,created_at",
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
    limit: "10",
  });
}

async function getStoryCharacter(storyId) {
  const rows = await db("messages", {
    story_id: `eq.${storyId}`,
    select: "character_id",
    order: "created_at.desc",
    limit: "1",
  });
  return rows[0]?.character_id;
}

async function latestStory(chatId) {
  const stories = await db("stories", {
    select: "*",
    order: "created_at.desc",
    limit: "1",
  });

  if (!stories.length) return null;

  const story = stories[0];
  const characterId = await getStoryCharacter(story.id);

  if (!characterId) return null;

  const result = { ...story, characterId };
  activeStories.set(chatId, result);
  return result;
}

async function generateReply(character, story, userText) {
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

Ты должен оставаться этим персонажем.
Не выходи из роли и не говори о том, что ты искусственный интеллект.
Реагируй естественно, учитывай прошлые события и развитие отношений.
Не пересказывай воспоминания без необходимости.

Сохранённые воспоминания:
${memoryText}
`;

  const completion = await groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [
      { role: "system", content: systemPrompt },
      ...history.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      { role: "user", content: userText },
    ],
    temperature: 0.7,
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
  const messages = await getMessages(story.id, 20);

  if (messages.length < 8) return;

  const transcript = messages
    .map((m) => `${m.role}: ${m.content}`)
    .join("\n");

  const result = await groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [
      {
        role: "system",
        content:
          "Выдели важные факты, события, обещания, переживания и изменения отношений. " +
          "Составь краткое самостоятельное воспоминание. Не выдумывай факты. " +
          "Если ничего важного нет, ответь NONE.",
      },
      { role: "user", content: transcript },
    ],
    temperature: 0.2,
    max_tokens: 250,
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
  const character = await getCharacter(story.characterId);

  if (!character) {
    await ctx.reply("Не удалось найти персонажа. Выбери его заново через /characters.");
    return;
  }

  await saveMessage(story.id, character.id, "user", text);

  const answer = await generateReply(character, story, text);

  await saveMessage(story.id, character.id, "assistant", answer);

  await ctx.reply(answer.slice(0, 4000));

  try {
    const allMessages = await db("messages", {
      story_id: `eq.${story.id}`,
      select: "id",
    });

    if (allMessages.length >= 8 && allMessages.length % 8 === 0) {
      await createMemory(story, character);
    }
  } catch (error) {
    console.error("Memory error:", error);
  }
}

bot.command("start", async (ctx) => {
  await ctx.reply(
    "Добро пожаловать в Memory AI!\n\n" +
    "/newcharacter — создать персонажа\n" +
    "/characters — выбрать персонажа\n" +
    "/newstory — начать новую историю\n" +
    "/stories — продолжить историю\n" +
    "/help — помощь"
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    "Команды Memory AI:\n\n" +
    "/newcharacter — создание персонажа\n" +
    "/characters — список персонажей\n" +
    "/newstory — новая история и сцена\n" +
    "/stories — список сохранённых историй\n\n" +
    "После выбора истории просто пиши персонажу обычными сообщениями."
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
    await ctx.reply("Персонажей пока нет. Создай первого командой /newcharacter.");
    return;
  }

  const keyboard = new InlineKeyboard();

  for (const character of characters) {
    keyboard.text(
      `${character.name} (${character.age})`,
      `char_${character.id}`
    ).row();
  }

  await ctx.reply("Выбери персонажа:", { reply_markup: keyboard });
});

bot.callbackQuery(/^char_(.+)$/, async (ctx) => {
  const character = await getCharacter(ctx.match[1]);

  if (!character) {
    await ctx.answerCallbackQuery({ text: "Персонаж не найден." });
    return;
  }

  selectedCharacters.set(ctx.chat.id, character.id);

  await ctx.answerCallbackQuery({ text: "Персонаж выбран." });
  await ctx.reply(
    `Выбран персонаж: ${character.name}\n\nТеперь используй /newstory, чтобы начать историю.`
  );
});

bot.command("newstory", async (ctx) => {
  const characterId = selectedCharacters.get(ctx.chat.id);

  if (!characterId) {
    await ctx.reply("Сначала выбери персонажа командой /characters.");
    return;
  }

  wizards.set(ctx.chat.id, {
    type: "story",
    index: 0,
    data: {},
    characterId,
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
  const characterId = await getStoryCharacter(storyId);

  if (!characterId) {
    await ctx.answerCallbackQuery({ text: "История пока пуста." });
    return;
  }

  const rows = await db("stories", {
    id: `eq.${storyId}`,
    select: "*",
    limit: "1",
  });

  if (!rows.length) {
    await ctx.answerCallbackQuery({ text: "История не найдена." });
    return;
  }

  activeStories.set(ctx.chat.id, {
    ...rows[0],
    characterId,
  });

  await ctx.answerCallbackQuery({ text: "История открыта." });
  await ctx.reply(`Продолжаем историю «${rows[0].title}». Можешь писать.`);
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
    selectedCharacters.set(chatId, character.id);
    wizards.delete(chatId);

    await ctx.reply(
      `Персонаж ${character.name} создан!\nТеперь используй /newstory.`
    );
    return;
  }

  if (wizard?.type === "story") {
    if (wizard.index === 0) {
      wizard.data.title = text;
      wizard.index++;
      await ctx.reply("Опиши начальную сцену. Где вы находитесь и что происходит?");
      return;
    }

    wizard.data.scene = text;

    const story = await insert("stories", {
      title: wizard.data.title,
      scene: wizard.data.scene,
    });

    const activeStory = {
      ...story,
      characterId: wizard.characterId,
    };

    activeStories.set(chatId, activeStory);
    wizards.delete(chatId);

    await ctx.reply("История создана. Персонаж входит в сцену...");

    try {
      await replyInStory(ctx, activeStory, wizard.data.scene);
    } catch (error) {
      console.error(error);
      await ctx.reply("Ошибка при создании сцены. Проверь логи Railway.");
    }
    return;
  }

  try {
    let story = activeStories.get(chatId);

    if (!story) {
      story = await latestStory(chatId);
    }

    if (!story) {
      await ctx.reply(
        "Сначала выбери персонажа через /characters, затем создай историю командой /newstory."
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
