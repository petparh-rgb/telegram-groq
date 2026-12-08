import { randomBytes } from "node:crypto";
import { InlineKeyboard } from "grammy";
import { analyzeLearningExample, appendLearningExample, describeLearningCues, LEARNING_LIMIT_BYTES, LearningLibraryFullError, updateLearningEntry } from "./learning-library.js";

import { describeLearningContent } from "./learning-content.js";

export const LEARNING_LABEL = "📚 Обучение бота";
const PENDING_MS = 5 * 60_000;
const PAGE_SIZE = 6;
const scopeName = recipient => recipient === null ? "Для всех" : "Для Софии";
const nonce = () => randomBytes(8).toString("hex");

async function downloadText(bot, token, doc) {
  const signal = AbortSignal.timeout(10_000);
  const { file_path: path } = await bot.api.getFile(doc.file_id, signal);
  if (!/^[\w-]+(?:\/[\w-]+)*\.[a-z0-9]+$/i.test(path || "")) throw new Error("Invalid Telegram file");
  const res = await fetch("https://api.telegram.org/file/bot" + token + "/" + path, { signal, redirect: "error" });
  if (!res.ok || !res.body || Number(res.headers.get("content-length") || 0) > LEARNING_LIMIT_BYTES) throw new Error("Invalid download");
  const reader = res.body.getReader(), chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > LEARNING_LIMIT_BYTES) throw new Error("Oversized download");
      chunks.push(value);
    }
    if (size !== doc.file_size) throw new Error("Incomplete download");
  } finally { await reader.cancel().catch(() => {}); }
  return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size));
}

export function registerLearningMenu(bot, { canAccess, read, token, download = doc => downloadText(bot, token, doc) }) {
  // Private input lives only in a size-bounded, timed in-memory draft.
  // Saving persists the digest and analyzed observations, never the draft.
  const drafts = new Map(), pendingRemoval = new Map(), downloading = new Set();
  const unavailable = ctx => ctx.reply("Раздел недоступен. Закончи активную сцену или звонок и попробуй снова.");
  const queue = (map, id, value) => map.set(id, { ...value, until: Date.now() + PENDING_MS });
  function clearDraft(id) {
    clearTimeout(drafts.get(id)?.expiry);
    drafts.delete(id);
  }
  function queueDraft(id, value) {
    clearDraft(id);
    queue(drafts, id, value);
    const entry = drafts.get(id);
    entry.expiry = setTimeout(() => {
      if (drafts.get(id) === entry) clearDraft(id);
    }, PENDING_MS);
    entry.expiry.unref?.();
    return entry;
  }
  const pending = (map, id) => {
    const value = map.get(id);
    if (value?.until >= Date.now()) return value;
    if (map === drafts) clearDraft(id);
    else map.delete(id);
    return null;
  };
  const authorized = (ctx, work) => async () => {
    if (!canAccess(ctx)) return;
    try { await work(); } catch { await unavailable(ctx); }
  };

  const showMenu = async (ctx, personalOnly = false) => {
    const { library, sofiaId } = await read(ctx.chat.id, x => x);
    const keyboard = new InlineKeyboard();
    if (sofiaId) keyboard.text("Для Софии", "learn:add:sofia");
    if (!personalOnly) keyboard.text("Для всех", "learn:add:all");
    keyboard.row().text("Примеры", "learn:list:" + (personalOnly ? "s" : "a") + ":0");
    if (personalOnly) keyboard.row().text("Общая библиотека", "learn:menu");
    const visible = library.entries.filter(e => !personalOnly || (sofiaId && e.recipient === sofiaId));
    const activeCount = visible.filter(e => e.enabled).length;
    await ctx.reply((personalOnly ? "📚 Обучение Софии" : LEARNING_LABEL) + "\nСохранено примеров: " + visible.length
      + " · включено: " + activeCount
      + "\nПодходящие включённые примеры учитываются вместе. Личные примеры имеют приоритет над общими."
      + "\nПришли пример после выбора получателя. До «Сохранить» можно присылать его частями. В библиотеке останутся только признаки темы, развития и стиля, не исходный текст.", { reply_markup: keyboard });
  };

  const openEntry = (library, id, sofiaId) => library.entries.find(e => e.id === id
    && (e.recipient === null || e.recipient === sofiaId));
  bot.on("message:text", async (ctx, next) => {
    if (!canAccess(ctx)) return next();
    const text = ctx.message.text.trim();
    const command = text.split(/\s+/, 1)[0].split("@", 1)[0];
    const id = ctx.chat.id;
    if (command === "/learning" || command === "/sofia_learning" || text === LEARNING_LABEL) {
      clearDraft(id);
      return authorized(ctx, () => showMenu(ctx, command === "/sofia_learning"))();
    }
    const current = pending(drafts, id);
    if (command === "/cancel" && (current || pending(pendingRemoval,id))) {
      clearDraft(id); pendingRemoval.delete(id);
      return ctx.reply("Отменено. Открой /learning, чтобы начать заново.");
    }
    if (command.startsWith("/")) { clearDraft(id); return next(); }
    if (!current) return next();
    try { await read(id, () => undefined); }
    catch { clearDraft(id); return unavailable(ctx); }
    // Do not reorder text and a file while Telegram is still downloading it.
    if (downloading.has(id)) return ctx.reply("Файл ещё обрабатывается. Дождись предпросмотра.");
    return preview(ctx, current, text);
  });

  async function preview(ctx, draft, input) {
    const id = ctx.chat.id;
    if (pending(drafts, id) !== draft) return;
    const part = input.trim();
    if (!part || /\p{Cc}/u.test(part.replace(/[\n\r\t]/g, ""))) {
      return ctx.reply("Пришли обычный текст или .txt в UTF-8.");
    }
    const combined = draft.input ? draft.input + "\n" + part : part;
    if (Buffer.byteLength(combined) > LEARNING_LIMIT_BYTES) {
      return ctx.reply("Эта часть не добавлена: общий объём превысит 128 КБ. Сохрани текущий пример или начни заново.");
    }
    let example;
    try { example = analyzeLearningExample(combined); }
    catch {
      queueDraft(id, { ...draft, input: combined });
      if (!draft.input) return ctx.reply("Добавь ещё текста: для предпросмотра нужно хотя бы 8 слов.");
      return;
    }
    return showPreview(ctx, draft, combined, example, draft.manualAdult === true);
  }

  async function showPreview(ctx, draft, input, automatic, manualAdult) {
    const id = ctx.chat.id;
    if (pending(drafts,id) !== draft) return;
    const forced = manualAdult && automatic.content.topic !== "sexual";
    const example = forced ? { ...automatic, content: { topic: "sexual", stages: [] } } : automatic;
    const entry = queueDraft(id, { ...draft, input, automatic, manualAdult: forced, example, stamp: nonce() });
    const keyboard = new InlineKeyboard().text("Сохранить", "learn:save:" + entry.stamp)
      .text("Отмена", "learn:discard:" + entry.stamp);
    if (automatic.content.topic !== "sexual") keyboard.row().text(
      forced ? "Вернуть автоанализ" : "Отметить 18+", "learn:" + (forced ? "autotopic:" : "adulttopic:") + entry.stamp
    );
    const markup = { reply_markup: keyboard };
    const text = scopeName(draft.recipient) + "\nПроверь, что сохранить:\n" + (forced
      ? "Тема: сексуальная тематика (18+), отмечена вручную. Этапы не добавлены."
      : describeLearningContent(example.content))
      + "\n\n" + describeLearningCues(example.cues)
      + "\n\nОбъём: " + Buffer.byteLength(input) + " байт. Можно прислать продолжение до сохранения.";
    if (Number.isSafeInteger(entry.previewId)) {
      try { await ctx.api.editMessageText(id, entry.previewId, text, markup); return; }
      catch (error) {
        if (!/message to edit not found|message can.t be edited/i.test(error?.description || "")) {
          // A generic refusal or network failure must not invalidate the only accessible preview.
          if (drafts.get(id) === entry) queueDraft(id, draft);
          return ctx.reply("Не удалось обновить предпросмотр. Изменение не сохранено, попробуй ещё раз.");
        }
      }
    }
    try {
      const sent = await ctx.reply(text, markup);
      if (drafts.get(id) === entry) entry.previewId = sent.message_id;
    } catch (error) {
      if (drafts.get(id) === entry) queueDraft(id, draft);
      throw error;
    }
  }

  bot.on("message:document", async (ctx, next) => {
    if (!canAccess(ctx)) return next();
    const id = ctx.chat.id, current = pending(drafts, id);
    if (!current) return next();
    try { await read(id, () => undefined); }
    catch { clearDraft(id); return unavailable(ctx); }
    const doc = ctx.message.document;
    if (!/\.txt$/i.test(doc.file_name || "") || !Number.isSafeInteger(doc.file_size)
      || doc.file_size < 1 || doc.file_size > LEARNING_LIMIT_BYTES) return ctx.reply("Подойдёт файл .txt в UTF-8, до 128 КБ.");
    if (downloading.has(id)) return ctx.reply("Файл ещё обрабатывается.");
    downloading.add(id);
    try { return await preview(ctx, current, await download(doc)); }
    catch { if (pending(drafts,id) === current) await ctx.reply("Файл не прочитан. Проверь UTF-8 и повтори загрузку."); }
    finally { downloading.delete(id); }
  });

  bot.callbackQuery("learn:menu", ctx => authorized(ctx, () => {
    pendingRemoval.delete(ctx.chat.id);
    return showMenu(ctx);
  })());
  bot.callbackQuery(/^learn:add:(sofia|all)$/, ctx => authorized(ctx, async () => {
    const { library, sofiaId } = await read(ctx.chat.id, x => x);
    if (ctx.match[1] === "sofia" && !sofiaId) return ctx.reply("Не удалось однозначно определить Софию в этом городе.");
    queueDraft(ctx.chat.id, { worldId: library.worldId, recipient: ctx.match[1] === "sofia" ? sofiaId : null });
    await ctx.reply("Вставь рассказ одним или несколькими сообщениями либо пришли .txt в UTF-8. Общий предел: 128 КБ. Предпросмотр обновится после каждой части. Отмена: /cancel.");
  })());
  bot.callbackQuery(/^learn:(adulttopic|autotopic):([a-f0-9]{16})$/, ctx => authorized(ctx, async () => {
    const id = ctx.chat.id;
    const draft = pending(drafts,id);
    if (!draft?.automatic || draft.stamp !== ctx.match[2]) return ctx.reply("Этот черновик устарел. Открой /learning.");
    if (downloading.has(id)) return ctx.reply("Файл ещё обрабатывается. Дождись предпросмотра.");
    const scope = await read(id, ({ library, sofiaId }) => library.worldId === draft.worldId
      && (draft.recipient === null || draft.recipient === sofiaId));
    if (!scope) return ctx.reply("Получатель изменился. Открой /learning заново.");
    return showPreview(ctx, draft, draft.input, draft.automatic, ctx.match[1] === "adulttopic");
  })());
  bot.callbackQuery(/^learn:(save|discard):([a-f0-9]{16})$/, ctx => authorized(ctx, async () => {
    const id = ctx.chat.id;
    const draft = pending(drafts, id);
    if (!draft?.example || draft.stamp !== ctx.match[2]) return ctx.reply("Этот черновик устарел. Открой /learning.");
    if (ctx.match[1] === "discard") { clearDraft(id); return ctx.reply("Пример не сохранён."); }
    const result = await read(id, async ({ library, sofiaId, save }) => {
      if (pending(drafts,id) !== draft || library.worldId !== draft.worldId
        || (draft.recipient !== null && sofiaId !== draft.recipient)) return null;
      let result;
      try { result = appendLearningExample(library, draft.example, draft.recipient); }
      catch (error) {
        if (error instanceof LearningLibraryFullError) return { full: true };
        throw error;
      }
      if (!result.duplicate) await save(result.library);
      return result;
    });
    if (drafts.get(id) === draft) clearDraft(id);
    await ctx.reply(!result ? "Получатель изменился. Открой /learning заново."
      : result.full ? "Библиотека заполнена. Удали ненужный пример перед добавлением."
      : result.duplicate ? "Такой пример для этого получателя уже есть."
      : (result.upgraded ? "Анализ сохранённого примера обновлён: " : "Пример сохранён: ") + scopeName(draft.recipient) + ".");
  })());
  bot.callbackQuery(/^learn:list:([as]):([0-4])$/, ctx => authorized(ctx, async () => {
    const { library, sofiaId } = await read(ctx.chat.id, x => x);
    const [mode, page] = [ctx.match[1], Number(ctx.match[2])];
    const all = library.entries.filter(e => (e.recipient === null && mode === "a") || (sofiaId && e.recipient === sofiaId)).reverse();
    const start = page * PAGE_SIZE;
    const keyboard = new InlineKeyboard();
    all.slice(start,start+PAGE_SIZE).forEach((e,i) => {
      keyboard.text((e.enabled ? "● " : "○ ") + (start+i+1) + " · " + scopeName(e.recipient), "learn:item:" + e.id).row();
    });
    if (page > 0) keyboard.text("Назад", "learn:list:" + mode + ":" + (page-1));
    if (start+PAGE_SIZE < all.length) keyboard.text("Дальше", "learn:list:" + mode + ":" + (page+1));
    keyboard.row().text("К библиотеке", "learn:menu");
    await ctx.reply(all.length ? "Сохранённые примеры. Выбери один, чтобы посмотреть признаки." : "Здесь пока нет примеров.", { reply_markup: keyboard });
  })());

  async function showEntry(ctx, id) {
    const { library, sofiaId } = await read(ctx.chat.id, x => x);
    const e = openEntry(library,id,sofiaId);
    if (!e) return ctx.reply("Пример больше недоступен.");
    await ctx.reply(scopeName(e.recipient) + " · " + (e.enabled ? "включён" : "выключен") + "\n" + describeLearningContent(e.content) + "\n\n" + describeLearningCues(e.cues), {
      reply_markup: new InlineKeyboard().text(e.enabled ? "Отключить" : "Включить", "learn:"+(e.enabled?"off":"on")+":"+id)
        .text("Удалить", "learn:askremove:"+id).row().text("Назад", "learn:list:a:0"),
    });
  }
  bot.callbackQuery(/^learn:item:([a-f0-9]{16})$/, ctx => authorized(ctx, () => showEntry(ctx,ctx.match[1]))());
  bot.callbackQuery(/^learn:(on|off|askremove):([a-f0-9]{16})$/, ctx => authorized(ctx, async () => {
    const [action, id] = [ctx.match[1],ctx.match[2]];
    const outcome = await read(ctx.chat.id, async ({ library, sofiaId, save }) => {
      if (!openEntry(library,id,sofiaId)) return null;
      if (action !== "askremove") await save(updateLearningEntry(library,id,action));
      return library.worldId;
    });
    if (!outcome) return ctx.reply("Пример больше недоступен.");
    if (action !== "askremove") return showEntry(ctx,id);
    const stamp = nonce();
    queue(pendingRemoval,ctx.chat.id,{ id, stamp, worldId: outcome });
    await ctx.reply("Удалить этот пример?", { reply_markup: new InlineKeyboard().text("Да, удалить","learn:remove:"+stamp).text("Отмена","learn:menu") });
  })());
  bot.callbackQuery(/^learn:remove:([a-f0-9]{16})$/, ctx => authorized(ctx, async () => {
    const id = ctx.chat.id, target = pending(pendingRemoval,id);
    if (!target || target.stamp !== ctx.match[1]) return ctx.reply("Подтверждение устарело.");
    pendingRemoval.delete(id);
    const removed = await read(id, async ({ library, sofiaId, save }) => {
      if (library.worldId !== target.worldId || !openEntry(library,target.id,sofiaId)) return false;
      await save(updateLearningEntry(library,target.id,"remove"));
      return true;
    });
    await ctx.reply(removed ? "Пример удалён." : "Пример больше недоступен.");
  })());
}
