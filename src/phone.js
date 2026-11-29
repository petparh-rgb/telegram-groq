import { InlineKeyboard } from "grammy";

export function createPhoneSystem({ db, groq, getCharacter, getActiveStory }) {
  const activeCalls = new Map();
const ringingCalls = new Map();
  
  async function sendPhoneMenu(ctx) {
    const story = getActiveStory(ctx.chat.id);
    const characters = story?.characters?.length
      ? story.characters
      : await db("characters", {
          select: "id,name,age",
          order: "created_at.desc",
          limit: "50",
        });

    const adults = characters.filter((c) => Number(c.age) >= 18);
    if (!adults.length) {
      await ctx.reply("Нет доступных совершеннолетних персонажей для звонка.");
      return;
    }

    const keyboard = new InlineKeyboard();
    for (const character of adults) {
      keyboard.text("📞 " + character.name, "phonecall_" + character.id).row();
    }
    await ctx.reply("Кому хочешь позвонить?", { reply_markup: keyboard });
  }

  async function startCall(ctx, characterId) {
    if (activeCalls.has(ctx.chat.id)) {
      await ctx.reply("У тебя уже идёт звонок. Заверши его командой /hangup.");
      return;
    }

    const character = await getCharacter(characterId);
    if (!character || Number(character.age) < 18) {
      await ctx.reply("Персонаж не найден или не подходит для звонка.");
      return;
    }

    const story = getActiveStory(ctx.chat.id);
    const rows = await db("calls", {}, "POST", {
      story_id: story?.id || null,
      caller_id: null,
      receiver_id: character.id,
      chat_id: ctx.chat.id,
      call_type: "outgoing",
      status: "active",
    });
    const call = rows[0];

    activeCalls.set(ctx.chat.id, {
      id: call.id,
      character,
      story,
    });

    await ctx.reply("📞 Соединение с " + character.name + "...");

    const greeting = await generateCharacterReply(character, story, []);
    await db("call_messages", {}, "POST", {
      call_id: call.id,
      speaker_type: "character",
      character_id: character.id,
      content: greeting,
    });

    await ctx.reply(character.name + ": " + greeting);
    await ctx.reply("Звонок начат. Пиши сообщения как обычно. Для завершения набери /hangup.");
  }

  async function generateCharacterReply(character, story, transcript) {
    const history = transcript.map((m) => ({
      role: m.speaker_type === "user" ? "user" : "assistant",
      content: m.speaker_type === "user"
        ? "Пользователь по телефону: " + m.content
        : character.name + ": " + m.content,
    }));

    const completion = await groq.chat.completions.create({
      model: "qwen/qwen3.8-27b",
      messages: [
        {
          role: "system",
          content:
            "Ты — " + character.name + ", совершеннолетний персонаж интерактивной истории. " +
            "Характер: " + (character.personality || "самостоятельный и естественный") + ". " +
            "Биография: " + (character.backstory || "не указана") + ". " +
            "Манера речи: " + (character.speech_style || "естественная") + ". " +
            "Тайны: " + (character.secrets || "не указаны") + ". " +
            "Ты разговариваешь с пользователем по телефону и физически находишься в другом месте. " +
            "Не описывай действия или мысли пользователя. Не утверждай, что собеседник уже приехал. " +
            "Учитывай контекст истории: " + (story?.scene || "нет активной истории") + ". " +
            "Отвечай только репликой персонажа, естественно и в его манере.",
        },
        ...history,
        {
          role: "user",
          content: history.length
            ? "Продолжи телефонный разговор."
            : "Ты ответила на звонок. Поздоровайся и начни разговор.",
        },
      ],
      temperature: 0.8,
      max_tokens: 700,
    });

    return completion.choices[0]?.message?.content?.trim()
      || "Алло? Я тебя слушаю.";
  }

  async function handleCallMessage(ctx, message) {
    const call = activeCalls.get(ctx.chat.id);
    if (!call) return false;

    const rows = await db("call_messages", {
      call_id: "eq." + call.id,
      select: "speaker_type,content,created_at",
      order: "created_at.asc",
      limit: "30",
    });

    await db("call_messages", {}, "POST", {
      call_id: call.id,
      speaker_type: "user",
      character_id: null,
      content: message,
    });

    const reply = await generateCharacterReply(call.character, call.story, rows.concat([{
      speaker_type: "user",
      content: message,
    }]));

    await db("call_messages", {}, "POST", {
      call_id: call.id,
      speaker_type: "character",
      character_id: call.character.id,
      content: reply,
    });

    await ctx.reply(call.character.name + ": " + reply);
    return true;
  }

  async function hangup(ctx) {
    const call = activeCalls.get(ctx.chat.id);
    if (!call) {
      await ctx.reply("Сейчас нет активного звонка.");
      return;
    }

    await db("calls", { id: "eq." + call.id }, "PATCH", {
      status: "completed",
      ended_at: new Date().toISOString(),
    });
    activeCalls.delete(ctx.chat.id);
    await ctx.reply("☎️ Звонок завершён. Разговор сохранён в истории звонков.");
  }

  return { sendPhoneMenu, startCall, handleCallMessage, hangup };
}
