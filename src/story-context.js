/** Asterisk spans are out-of-character instructions, never spoken dialogue. */
export function parsePlayerTurn(content = "") {
  const text = String(content || "");
  const segments = [];
  const pattern = /(?<![\\*])(\*{1,2})(?!\*)([^*]+?)(?<!\\)\1(?!\*)/gu;
  let cursor = 0;
  let match;
  const push = (type, value) => {
    const clean = value.trim();
    if (clean) segments.push({ type, text: clean });
  };
  while ((match = pattern.exec(text)) !== null) {
    push("speech", text.slice(cursor, match.index));
    push("direction", match[2]);
    cursor = pattern.lastIndex;
  }
  push("speech", text.slice(cursor));
  return segments;
}

export function playerSpeechOnly(content = "") {
  return parsePlayerTurn(content).filter(({type}) => type === "speech").map(({text}) => text).join("\n");
}

export function storyPlayerDialogueMessage(content = "", playerName = "Макс") {
  const spoken = playerSpeechOnly(content);
  return spoken ? { role: "user", content: `${playerName}: ${spoken}` } : null;
}

export function formatPlayerTurnForContext(content = "", { includeDirections = false } = {}) {
  return parsePlayerTurn(content).flatMap(({type,text}) => type === "speech"
    ? [`[РЕПЛИКА/ТЕКСТ МАКСА]: ${text}`]
    : includeDirections ? [`[СКРЫТАЯ РЕЖИССУРА — НЕ ПРОИЗНЕСЕНО]: ${text}`] : []
  ).join("\n");
}

export function formatStoryTranscript(messages, characters = [], playerName = "ПОЛЬЗОВАТЕЛЬ", { includeDirections = false } = {}) {
  const roster = new Map(characters.map((character) => [String(character.id), character]));
  return messages.flatMap((message) => {
    if (message.role === "user") {
      if (includeDirections) return parsePlayerTurn(message.content).map(({type,text}) =>
        type==="speech" ? `${playerName} [РЕПЛИКА]: ${text}` : `[СКРЫТАЯ РЕЖИССУРА, НЕ РЕПЛИКА]: ${text}`
      );
      const spoken = formatPlayerTurnForContext(message.content);
      return spoken ? [`${playerName} [ПОЛЬЗОВАТЕЛЬ]:\n${spoken}`] : [];
    }
    const character = roster.get(String(message.character_id));
    return character
      ? [`${character.name} [ID: ${character.id}]: ${message.content}`]
      : [`НЕОПОЗНАННЫЙ УЧАСТНИК [character_id: ${message.character_id ?? "нет"}]: ${message.content}`];
  }).join("\n");
}

// Keep recent prior directions out of spoken dialogue. A short "дальше" or a
// provider timeout must not erase a preceding author instruction.
export function recentAuthorDirections(history = []) {
  const turns=history.filter(m=>m.role==="user").slice(0,-1).slice(-8);
  const items=turns.flatMap(m=>parsePlayerTurn(m.content)
    .filter(x=>x.type==="direction").map(x=>x.text.slice(0,320))).slice(-4);
  if(!items.length)return "";
  return [
    "ПРЕДЫДУЩИЕ АВТОРСКИЕ РЕМАРКИ ЭТОЙ СЦЕНЫ (от старых к новым, не произнесены):",
    ...items.map(text=>"[СКРЫТАЯ РЕЖИССУРА]: "+text),
    "Новая ремарка и фактические события важнее прежних. Не повторяй выполненное и не превращай план в факт. Персонажи не слышали этот текст.",
  ].join("\n");
}

function normalizeForRepetition(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^а-яa-z0-9]+/gi, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function splitSentences(value) {
  return String(value || "")
    .replace(/\r/g, "")
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((part) => part.trim().replace(/^[-—•*\s]+/, ""))
    .filter((part) => part.length >= 35 && part.split(/\s+/).length >= 6);
}

function sentenceSimilarity(left, right) {
  const a = new Set(normalizeForRepetition(left).split(" ").filter((word) => word.length > 2));
  const b = new Set(normalizeForRepetition(right).split(" ").filter((word) => word.length > 2));
  if (a.size < 6 || b.size < 6) return 0;
  let intersection = 0;
  for (const word of a) if (b.has(word)) intersection++;
  return intersection / Math.min(a.size, b.size);
}

export function findRepetitions(answer, previousReplies = []) {
  const sentences = splitSentences(answer);
  const issues = [];
  const seen = [];
  const normalizedAnswer = normalizeForRepetition(answer);
  const answerWordCount = normalizedAnswer.split(" ").filter(Boolean).length;

  // Catch duplicated short or paragraph-length replies even when they do not
  // contain a sentence long enough for splitSentences().
  if (normalizedAnswer) {
    for (const reply of previousReplies) {
      const normalizedReply = normalizeForRepetition(reply);
      if (!normalizedReply) continue;
      const replyWordCount = normalizedReply.split(" ").filter(Boolean).length;
      if (
        normalizedAnswer === normalizedReply ||
        (answerWordCount >= 5 && replyWordCount >= 5 &&
          sentenceSimilarity(answer, reply) >= 0.82)
      ) {
        issues.push("Повтор всей реплики: " + String(reply).slice(0, 220));
        break;
      }
    }
  }

  for (const sentence of sentences) {
    const normalized = normalizeForRepetition(sentence);
    const duplicateInside = seen.some((prior) =>
      normalized === normalizeForRepetition(prior) ||
      sentenceSimilarity(sentence, prior) >= 0.82
    );
    if (duplicateInside) {
      issues.push("Повтор внутри ответа: " + sentence);
      continue;
    }
    seen.push(sentence);

    const duplicateBefore = previousReplies.some((reply) =>
      splitSentences(reply).some((prior) =>
        normalized === normalizeForRepetition(prior) ||
        sentenceSimilarity(sentence, prior) >= 0.86
      )
    );
    if (duplicateBefore) {
      issues.push("Повтор недавней реплики: " + sentence);
    }
  }

  return [...new Set(issues)].slice(0, 6);
}

export function buildAntiRepetitionContext(messages, characters = [], currentCharacterId = null) {
  const roster = new Map(
    characters.map((character) => [String(character.id), character])
  );
  const recent = messages.slice(-18);
  if (!recent.length) return "Недавних реплик пока нет.";

  return recent.map((message) => {
    if (message.role === "user") {
      const spoken = playerSpeechOnly(message.content);
      return spoken ? `Пользователь: ${spoken.slice(0, 500)}` : "";
    }
    const character = roster.get(String(message.character_id));
    const label = character
      ? `${character.name} [ID: ${character.id}]`
      : `Неопознанный участник [ID: ${message.character_id ?? "нет"}]`;
    const own = String(message.character_id) === String(currentCharacterId)
      ? " (ТВОЯ ПРЕДЫДУЩАЯ РЕПЛИКА)"
      : "";
    return `${label}${own}: ${String(message.content || "").slice(0, 700)}`;
  }).filter(Boolean).join("\n");
}


export function formatSceneContinuityContext({
  story = {},
  characters = [],
  previousState = "",
  transcript = "",
  latestEvent = "",
} = {}) {
  const roster = characters.map((character) =>
    `- ${character.name || "Без имени"} [ID: ${character.id ?? "неизвестен"}]`
  ).join("\n") || "Список персонажей недоступен.";

  return [
    "ИСТОРИЯ: " + (story.title || "Без названия"),
    "НАЧАЛЬНАЯ СЦЕНА (только исходная точка): " + (story.scene || "Не указана"),
    "ДОЛГОСРОЧНОЕ РЕЗЮМЕ ИСТОРИИ (может содержать важные прежние события): " + (story.summary || "Нет."),
    "СПИСОК УЧАСТНИКОВ И ИХ ID:\n" + roster,
    "ПРЕДЫДУЩИЙ СНИМОК (может быть устаревшим):\n" + (previousState || "Нет."),
    "ХРОНОЛОГИЯ ПОСЛЕДНИХ СОБЫТИЙ ОТ СТАРЫХ К НОВЫМ:\n" + (transcript || "Сообщений пока нет."),
    latestEvent
      ? "ПОСЛЕДНЯЯ СОХРАНЁННАЯ РЕПЛИКА (она также присутствует в хронологии; использовать как контрольную точку):\n" + latestEvent
      : "",
    "ЗАДАЧА: пересобери состояние после учёта всей хронологии. Не копируй устаревшие факты из снимка, если поздние сообщения их изменили.",
  ].filter(Boolean).join("\n\n");
}


const SILENCE_META_PATTERNS = [
  /не\s+стану\s+повторять/i,
  /не\s+буду\s+повторять/i,
  /не\s+хочу\s+повторяться/i,
  /не\s+стану\s+вмешиваться/i,
  /не\s+буду\s+вмешиваться/i,
  /пока\s+(?:внимательно\s+)?(?:наблюдаю|слежу\s+за\s+происходящим)/i,
  /жду\s+(?:подходящего|удобного)\s+момента/i,
  /остаюсь\s+в\s+стороне/i,
  /пока\s+(?:просто\s+)?молчу/i,
  /мне\s+(?:пока\s+)?нечего\s+(?:добавить|сказать)/i,
  /пока\s+не\s+буду\s+(?:говорить|вмешиваться)/i,
];

/**
 * Detects generated narration whose only purpose is to explain why a character
 * is staying silent. Such meta-commentary is not an in-world contribution.
 */
export function isSilenceMetaComment(value) {
  const text = String(value || "").trim();
  if (!text || text.split(/\s+/).length > 65) return false;
  return SILENCE_META_PATTERNS.some((pattern) => pattern.test(text));
}


/** Only call this on an already participation-filtered summary. A generated
 * summary is context, not independent proof of what someone did or agreed to. */
export function formatFallbackStoryMemory(storySummary) {
  const summary=typeof storySummary==="string"
    ? storySummary.replace(/\[\[(?:KEEP:[A-Z_]+|\/KEEP)\]\]/gu,"").trim()
    : "";
  if(!summary)return "";
  const clipped=summary.length<=900?summary:summary.slice(0,600)+" … "+summary.slice(-285);
  return "СОХРАНЁННАЯ СВОДКА ТЕКУЩЕЙ ИСТОРИИ (не прямая цитата):\n"+clipped+
    "\nПоследние доступные реплики важнее сводки. Не выдавай предложения за произошедшие события.";
}

export function limitProviderMessages(messages, maxChars = 18_000, options = {}) {
  if (!Array.isArray(messages)) return messages;

  const systemMessages = messages.filter((message) =>
    message && ["system", "developer"].includes(message.role)
  );
  const conversation = messages.filter((message) =>
    message && !["system", "developer"].includes(message.role)
  );

  const clip = (value, limit) => {
    const content = typeof value === "string" ? value : JSON.stringify(value ?? "");
    if (content.length <= limit) return content;
    if (limit <= 80) return content.slice(-limit);
    const headLength = Math.floor((limit - 40) * 0.7);
    const tailLength = limit - 40 - headLength;
    return content.slice(0, headLength)
      + "\n...[часть контекста сокращена]...\n"
      + content.slice(-tailLength);
  };

  const clipPrioritySystemContent = (value, limit) => {
    const original = typeof value === "string" ? value : JSON.stringify(value ?? "");
    const marker = /\[\[KEEP:([A-Z_]+)\]\]([\s\S]*?)\[\[\/KEEP\]\]/g;
    const matches = [...original.matchAll(marker)];
    if (!matches.length) return clip(original, limit);

    const priorities = [
      "VERIFIED_CITY_PLACE",
      "VERIFIED_CITY_OUTFIT",
      "VERIFIED_CITY_GIFT",
      "RECALL_EVIDENCE",
      "RECENT_DIALOGUE",
      "STORY_SUMMARY",
      "SCENE_STATE",
      "PLAYER_AGENCY",
      "RELATIONSHIP_RULES",
      "CORE_RULES",
      "CHARACTER_IDENTITY",
      "ARCHIVED_EVIDENCE",
      "LONG_TERM_MEMORY",
      "ARCHIVED_FACTS",
      "WORLD_LIFE",
      "CHARACTER_MEMORY",
      "PRIVATE_PHONE",
      "USER_PROFILE",
      "RELATIONSHIP_METRICS",
      "RELATIONSHIPS",
    ];
    const sectionCaps = {
      VERIFIED_CITY_PLACE: 750,
      VERIFIED_CITY_OUTFIT: 560,
      VERIFIED_CITY_GIFT: 750,
      RECALL_EVIDENCE: 1500,
      RECENT_DIALOGUE: 3000,
      SCENE_STATE: 450,
      PLAYER_AGENCY: 700,
      RELATIONSHIP_RULES: 900,
      CORE_RULES: 1_200,
      CHARACTER_IDENTITY: 400,
      LONG_TERM_MEMORY: 1_500,
      ARCHIVED_FACTS: 1_500,
      ARCHIVED_EVIDENCE: 1_450,
      WORLD_LIFE: 900,
      CHARACTER_MEMORY: 700,
      PRIVATE_PHONE: 350,
      STORY_SUMMARY: 850,
      USER_PROFILE: 120,
      RELATIONSHIP_METRICS: 80,
      RELATIONSHIPS: 150,
    };
    const prefix = original.slice(0, matches[0].index);
    const last = matches[matches.length - 1];
    const suffix = original.slice(last.index + last[0].length);
    if (original.length <= limit) return original.replace(marker, "$2");

    const prefixBudget = Math.min(prefix.length, Math.floor(limit * 0.18), 1_800);
    const suffixBudget = Math.min(suffix.length, Math.floor(limit * 0.12), 1_200);
    const separator = "\n...[контекст сокращён с сохранением приоритетных данных]...\n";
    let remaining = Math.max(0, limit - prefixBudget - suffixBudget - separator.length * 2);
    const selected = new Map(matches.map((match) => [match[1], match[2].trim()]));
    const kept = [];
    for (const name of priorities) {
      const block = selected.get(name);
      if (!block || remaining <= 0) continue;
      const allowance = Math.min(block.length, sectionCaps[name] || 500, remaining - (kept.length ? separator.length : 0));
      if (allowance <= 0) continue;
      kept.push(block.length <= allowance ? block : clip(block, allowance));
      remaining -= allowance + (kept.length > 1 ? separator.length : 0);
    }

    const prefixText = prefix.length > prefixBudget ? clip(prefix, prefixBudget) : prefix;
    const suffixText = suffix.length > suffixBudget ? suffix.slice(-suffixBudget) : suffix;
    return [
      prefixText,
      ...kept,
      suffixText,
    ].filter(Boolean).join(separator).slice(0, limit);
  };

  // System prompts can be large, but must never consume the entire budget.
  // Reserve room for the newest user instruction and recent dialogue.
  const requestedSystemBudget = Number(options?.systemBudgetChars);
  const defaultSystemBudget = Math.floor(maxChars * 0.5);
  let systemRemaining = Math.min(9_000, Math.max(0,
    Number.isFinite(requestedSystemBudget) ? requestedSystemBudget : defaultSystemBudget
  ));
  const keptSystem = [];
  for (const message of systemMessages) {
    if (systemRemaining <= 0) break;
    const original = typeof message.content === "string"
      ? message.content
      : JSON.stringify(message.content ?? "");
    const content = clipPrioritySystemContent(original, Math.min(original.length, systemRemaining));
    if (content) {
      keptSystem.push({ ...message, content });
      systemRemaining -= content.length;
    }
  }

  let remaining = Math.max(0, maxChars - keptSystem.reduce(
    (sum, message) => sum + String(message.content || "").length, 0
  ));
  const keptConversation = [];

  // Always preserve the final message: it normally contains the actual
  // instruction for this character's current turn.
  if (conversation.length && remaining > 0) {
    const latest = conversation[conversation.length - 1];
    const original = typeof latest.content === "string"
      ? latest.content
      : JSON.stringify(latest.content ?? "");
    const budget = Math.min(original.length, remaining, 6_000);
    keptConversation.unshift({
      ...latest,
      content: clip(original, budget),
    });
    remaining -= budget;
  }

  // Fill the remaining space with the newest prior messages, preserving order.
  for (let index = conversation.length - 2; index >= 0 && remaining > 0; index -= 1) {
    const message = conversation[index];
    const original = typeof message.content === "string"
      ? message.content
      : JSON.stringify(message.content ?? "");
    if (original.length <= remaining) {
      keptConversation.unshift(message);
      remaining -= original.length;
    } else {
      keptConversation.unshift({
        ...message,
        content: clip(original, remaining),
      });
      remaining = 0;
      break;
    }
  }

  return [...keptSystem, ...keptConversation];
}


/**
 * Keeps the user's authored scene premise distinct from the evolving scene state.
 * The premise remains canon unless the user explicitly changes it; the latest
 * user turn is the immediate instruction for the current response.
 */
export function buildSceneInstructionContext({ scene = "", latestUserMessage = "" } = {}) {
  const premise = String(scene || "").trim();
  const instruction = formatPlayerTurnForContext(latestUserMessage, { includeDirections: true });
  return [
    "ОБЯЗАТЕЛЬНАЯ СЦЕНАРНАЯ ВВОДНАЯ, ЗАДАННАЯ ПОЛЬЗОВАТЕЛЕМ:",
    premise || "Пользователь не задавал отдельную вводную сцену.",
    "Это авторская основа истории, а не необязательная подсказка. Сохраняй заданные обстоятельства, роли, отношения, место, присутствующих участников и исходную ситуацию. Не переворачивай их смысл и не заменяй противоположным сценарием.",
    "Сценарную вводную можно менять только в той части, которую пользователь явно изменил более поздним сообщением или подтверждённым событием. Остальные условия продолжают действовать.",
    "ПРЯМОЕ УКАЗАНИЕ ПОЛЬЗОВАТЕЛЯ НА ТЕКУЩИЙ ХОД:",
    instruction || "Отдельное указание на текущий ход не передано.",
    "РЕЖИССУРА: фрагменты между *одной* или **двумя** звёздочками задают развитие сцены вне диалога. Макс их не произносил. Персонажи не слышат эти указания, не знают намерений автора, не пересказывают команды и не отвечают на них как на реплику. Используй указания, чтобы естественно развить текущий сюжет; персонаж может заметить только конкретное действие, которое действительно проявилось и которое он мог наблюдать или о котором ему рассказали.",
    "Обычный текст вне звёздочек может быть репликой Макса. В смешанном сообщении учитывай порядок реплик и ремарок, но разделяй их. Если весь ход — ремарка, не выдумывай слов за Макса.",
    "Отличай явное описание уже совершённого действия от плана, будущего события или пожелания. Если автор прямо установил, что действие уже произошло, считай его уже совершённым; будущий шаг не записывай как факт до его исполнения. Не назначай персонажам внутреннее согласие и не решай следующий шаг Макса."
  ].join("\n");
}
