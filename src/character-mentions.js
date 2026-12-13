const RUSSIAN_WORD = /[\p{L}\p{N}]+/gu;

const approvedAliases = Object.freeze({
  "дмитрий": ["Дима", "Димка"],
  "роман": ["Рома", "Ромка"],
  "сюзи": ["Сузи", "Сьюзи"],
});

function normalize(value) {
  return String(value || "")
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function inflectedForms(value) {
  const name = normalize(value);
  if (!name) return [];
  const forms = new Set([name]);
  const parts = name.split(/\s+/);
  const first = parts[0];
  const add = (stem, endings) => endings.forEach((ending) => forms.add(stem + ending));

  if (/[ая]$/.test(first)) {
    const stem = first.slice(0, -1);
    if (first.endsWith("а")) add(stem, ["ы", "е", "у", "ой", "ою"]);
    else add(stem, ["и", "е", "ю", "ей", "ею"]);
  } else if (first.endsWith("й")) {
    add(first.slice(0, -1), ["я", "ю", "ем", "е"]);
  } else if (first.endsWith("ь")) {
    add(first.slice(0, -1), ["я", "ю", "ем", "е"]);
  } else {
    add(first, ["а", "у", "ом", "е"]);
  }

  for (const form of [...forms]) {
    if (parts.length > 1) forms.add([form, ...parts.slice(1)].join(" "));
  }
  return [...forms].filter(Boolean);
}

export function resolveCharacterMentions(text, characters = []) {
  return createCharacterMentionResolver(characters)(text);
}

// Build once for a batch of replies from the same directory. Keeping the
// index local avoids sharing identities between worlds or subsequent turns.
export function createCharacterMentionResolver(characters = []) {
  const aliases = new Map();
  const firstWords = new Set();
  for (const character of Array.isArray(characters) ? characters : []) {
    if (!character?.id || !character?.name) continue;
    const canonicalName = String(character.name).trim();
    const firstName = canonicalName.split(/\s+/)[0];
    const forms = new Set([
      ...inflectedForms(firstName),
      ...inflectedForms(canonicalName),
    ]);
    for (const alias of approvedAliases[normalize(canonicalName)] || []) {
      for (const form of inflectedForms(alias)) forms.add(form);
    }
    for (const part of canonicalName.split(/\s+/)) {
      for (const form of inflectedForms(part)) forms.add(form);
    }
    for (const alias of forms) {
      const key = normalize(alias);
      if (!key) continue;
      firstWords.add(key.split(" ", 1)[0]);
      const matches = aliases.get(key) || new Map();
      matches.set(String(character.id), { id: String(character.id), name: canonicalName });
      aliases.set(key, matches);
    }
  }

  return text => matchCharacterMentions(text, aliases, firstWords);
}

function matchCharacterMentions(text, aliases, firstWords) {
  const words = String(text || "").match(RUSSIAN_WORD) || [];
  const resolved = new Map();
  const ambiguous = new Map();
  // Prefer the longest matching alias at each position. This lets a full name
  // disambiguate a shared first name (e.g. Анна Иванова vs Анна Петрова).
  for (let index = 0; index < words.length;) {
    if (!firstWords.has(normalize(words[index]))) {
      index += 1;
      continue;
    }
    let matched = false;
    const maxLength = Math.min(6, words.length - index);
    for (let length = maxLength; length >= 1; length -= 1) {
      const rawAlias = words.slice(index, index + length).join(" ");
      const key = normalize(rawAlias);
      const matches = aliases.get(key);
      if (!matches) continue;
      if (matches.size > 1) {
        ambiguous.set(key, [...matches.values()]);
      } else {
        const match = [...matches.values()][0];
        resolved.set(match.id, { ...match, matchedText: rawAlias });
      }
      index += length;
      matched = true;
      break;
    }
    if (!matched) index += 1;
  }

  return {
    mentions: [...resolved.values()],
    ambiguous: [...ambiguous.entries()].map(([matchedText, matches]) => ({ matchedText, matches })),
  };
}

export function formatCharacterMentionContext(resolution = {}) {
  const mentions = Array.isArray(resolution.mentions) ? resolution.mentions : [];
  const ambiguous = Array.isArray(resolution.ambiguous) ? resolution.ambiguous : [];
  if (!mentions.length && !ambiguous.length) return "";
  const lines = [
    "РАСПОЗНАННЫЕ УПОМИНАНИЯ ПЕРСОНАЖЕЙ (КАНОНИЧЕСКИЕ ID):",
    ...mentions.map((item) => "- «" + item.matchedText + "» = " + item.name + " [ID: " + item.id + "]"),
    ...ambiguous.map((item) => "- «" + item.matchedText + "» неоднозначно: " + item.matches.map((entry) => entry.name + " [ID: " + entry.id + "]").join("; ")),
    "Это идентификация упомянутых лиц. Обычное упоминание само по себе НЕ добавляет персонажа в сцену. Исключение — распознанное авторское событие прибытия в звёздочках: такой персонаж включается в текущую историю до генерации ответа. Упоминание не даёт персонажу знания о событиях, которых он не видел и о которых ему не рассказали.",
  ];
  return lines.join("\n");
}

export function formatCharacterIdentityRules(characters = [], playerName = "Макс") {
  const unique = new Map();
  for (const character of Array.isArray(characters) ? characters : []) {
    const id = String(character?.id || "").trim();
    const name = String(character?.name || "").trim();
    if (!id || !name) continue;
    unique.set(id, { id, name });
  }
  const lines = [...unique.values()]
    .sort((a, b) => a.name.localeCompare(b.name, "ru"))
    .map((item) => {
      const aliases = approvedAliases[normalize(item.name)] || [];
      return `- «${item.name}» — единственное каноническое имя персонажа [ID: ${item.id}]. Допустимые обращения: ${[item.name, ...aliases].join(", ")}. В повествовании используй каноническое имя.`;
    });
  return [
    "СТРОГАЯ ФИКСАЦИЯ ИМЁН И ЛИЧНОСТЕЙ:",
    ...lines,
    `- «${String(playerName || "Макс").trim()}» — пользователь-человек, а не персонаж ИИ и не псевдоним другого персонажа. Не создавай для него character_id.`,
    "- Не придумывай персонажам другие имена, фамилии, прозвища или альтернативные личности. Не заменяй одного участника другим.",
    "- Если в источнике встречается имя, которого нет в реестре, не приписывай его существующему персонажу и не сохраняй такой факт как достоверный.",
    "- При упоминании участника используй его каноническое имя из реестра; ID важнее сходства имён.",
  ].join("\n");
}
