/**
 * The player uses *single-star* or **double-star** spans as authorial plot events.
 * Events may describe Max, another character, or the scene itself.
 */
export function parsePlayerTurn(content = "") {
  const text = String(content || "");
  const segments = [];
  const pattern = /(\*\*|\*)([\s\S]+?)\1/g;
  let cursor = 0;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    const before = text.slice(cursor, match.index).trim();
    if (before) segments.push({ type: "speech", text: before });
    const action = String(match[2] || "").trim();
    if (action) segments.push({ type: "action", text: action });
    cursor = pattern.lastIndex;
  }
  const tail = text.slice(cursor).trim();
  if (tail) segments.push({ type: "speech", text: tail });
  if (!segments.length && text.trim()) segments.push({ type: "speech", text: text.trim() });
  return segments;
}

export function formatPlayerTurnForContext(content = "") {
  const segments = parsePlayerTurn(content);
  if (!segments.length) return "";
  return segments.map((segment) => segment.type === "action"
    ? `[АВТОРСКОЕ СОБЫТИЕ — УЖЕ ПРОИЗОШЛО]: ${segment.text}`
    : `[РЕПЛИКА/ТЕКСТ МАКСА]: ${segment.text}`
  ).join("\n");
}

export function formatStoryTranscript(messages, characters = [], playerName = "ПОЛЬЗОВАТЕЛЬ") {
  const roster = new Map(
    characters.map((character) => [String(character.id), character])
  );

  return messages.map((message) => {
    if (message.role === "user") {
      return `${playerName} [ПОЛЬЗОВАТЕЛЬ]:\n${formatPlayerTurnForContext(message.content)}`;
    }

    const character = roster.get(String(message.character_id));
    if (character) {
      return `${character.name} [ID: ${character.id}]: ${message.content}`;
    }

    return `НЕОПОЗНАННЫЙ УЧАСТНИК [character_id: ${message.character_id ?? "нет"}]: ${message.content}`;
  }).join("\n");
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
      return `Пользователь: ${String(message.content || "").slice(0, 500)}`;
    }
    const character = roster.get(String(message.character_id));
    const label = character
      ? `${character.name} [ID: ${character.id}]`
      : `Неопознанный участник [ID: ${message.character_id ?? "нет"}]`;
    const own = String(message.character_id) === String(currentCharacterId)
      ? " (ТВОЯ ПРЕДЫДУЩАЯ РЕПЛИКА)"
      : "";
    return `${label}${own}: ${String(message.content || "").slice(0, 700)}`;
  }).join("\n");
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
      const allowance = Math.min(block.length, sectionCaps[name] || 500, remaining);
      if (allowance <= 0) continue;
      kept.push(block.length <= allowance ? block : clip(block, allowance));
      remaining -= allowance;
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
  const instruction = formatPlayerTurnForContext(latestUserMessage);
  return [
    "ОБЯЗАТЕЛЬНАЯ СЦЕНАРНАЯ ВВОДНАЯ, ЗАДАННАЯ ПОЛЬЗОВАТЕЛЕМ:",
    premise || "Пользователь не задавал отдельную вводную сцену.",
    "Это авторская основа истории, а не необязательная подсказка. Сохраняй заданные обстоятельства, роли, отношения, место, присутствующих участников и исходную ситуацию. Не переворачивай их смысл и не заменяй противоположным сценарием.",
    "Сценарную вводную можно менять только в той части, которую пользователь явно изменил более поздним сообщением или подтверждённым событием. Остальные условия продолжают действовать.",
    "ПРЯМОЕ УКАЗАНИЕ ПОЛЬЗОВАТЕЛЯ НА ТЕКУЩИЙ ХОД:",
    instruction || "Отдельное указание на текущий ход не передано.",
    "АВТОРСКИЕ СОБЫТИЯ В СООБЩЕНИИ ПОЛЬЗОВАТЕЛЯ: любой фрагмент между одиночными *звёздочками* или двойными **звёздочками** — это не цитата, не реплика и не просьба обсудить возможность события. Это прямое авторское указание: описанное событие УЖЕ ПРОИЗОШЛО и является каноном текущей сцены. Оно может описывать действие Макса, действие любого другого персонажа, телесное действие, нелепое/комическое происшествие или изменение обстановки. Не требуй, чтобы Макс сам совершал действие: например, *Артём пукает в компот* означает, что Артём действительно пукает в компот; *Макс пришёл на кухню, пока Артём блевал носом* означает, что Макс застал Артёма именно в таком состоянии. Не смягчай, не отменяй и не заменяй авторское событие более правдоподобным вариантом. Сразу продолжай сцену ПОСЛЕ этого события: персонажи, которые могли его видеть или узнать о нём, реагируют согласно своим характерам, а событие влияет на дальнейшие действия, отношения и память. Не превращай описание в произнесённые слова и не приписывай его Максу как реплику. Обычный текст вне звёздочек остаётся репликой или текстовым указанием; если сообщение смешанное, сохраняй исходный порядок. Если авторское событие описывает прибытие персонажа из библиотеки по имени или @имени (например, *Приезжает Дмитрий* или *приезжает @дмитрий*), этот персонаж автоматически становится участником текущей истории и физически входит в текущую сцену до генерации ответа. Его/её личность, память и отношения загружаются как для полноценного участника; персонаж должен получить возможность отреагировать уже на своё появление. Не создавай новую историю и не считай простое упоминание вне события прибытия появлением. Авторское управление внешними действиями и событиями не означает автоматического назначения персонажам мыслей, чувств или внутреннего согласия.",
    "Сначала точно выполни смысл последнего сообщения пользователя. Не игнорируй его, не спорь с заданной ситуацией и не подменяй действие пользователя противоположным. Если указание описывает действие или событие, считай его уже совершённым в рамках истории и покажи логичную реакцию персонажа. Не придумывай за пользователя следующий шаг."
  ].join("\n");
}
