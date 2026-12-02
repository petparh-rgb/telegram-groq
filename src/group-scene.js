export function normalizeStoryGenerationMode(value) {
  return value === "group" ? "group" : "individual";
}

export function parseGroupSceneOutput(raw, characters = []) {
  const fence = String.fromCharCode(96).repeat(3);
  const text = String(raw || "").trim().split(fence).join("").replace(/^json\s*/i, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("JSON object not found");

  let parsed;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error("Invalid JSON");
  }

  if (!Array.isArray(parsed.contributions)) throw new Error("contributions must be an array");
  const expected = new Set(characters.map((character) => String(character.id)));
  if (!expected.size) throw new Error("No active characters");

  const seen = new Set();
  const contributions = [];
  const escapeRegExp = (value) => String(value).replace(/[.*+?^$|()[\]\\]/g, "\\$&");

  for (const item of parsed.contributions) {
    const id = String(item && item.character_id !== undefined ? item.character_id : "");
    let content = String(item && item.text !== undefined ? item.text : "").trim();

    if (!expected.has(id)) throw new Error("Unknown character ID");
    if (seen.has(id)) throw new Error("Duplicate character contribution");
    if (/^\s*(?:Макс|ПОЛЬЗОВАТЕЛЬ)\s*:/imu.test(content)) {
      throw new Error("Player dialogue label is not allowed");
    }

    const author = characters.find((character) => String(character.id) === id);
    const ownLabel = new RegExp(
      "^\\s*(?:\\*\\*)?" + escapeRegExp(author ? author.name || "" : "") + "\\s*:\\s*(?:\\*\\*)?",
      "iu"
    );
    content = content.replace(ownLabel, "").trim();

    for (const other of characters) {
      if (String(other.id) === id || !other.name) continue;
      const foreignLabel = new RegExp(
        "(?:^|\\n)\\s*(?:\\*\\*)?" + escapeRegExp(other.name) + "\\s*:",
        "iu"
      );
      if (foreignLabel.test(content)) {
        throw new Error("Foreign character dialogue label is not allowed");
      }
    }

    if (!content || content.length > 5000) throw new Error("Empty or oversized contribution");
    seen.add(id);
    contributions.push({ character_id: id, text: content });
  }

  if (seen.size !== expected.size) throw new Error("A character contribution is missing");
  // Keep the model's contribution order: it is the chronology of the unified scene.
  // The set/duplicate checks above already guarantee exactly one entry per active character.
  return contributions;
}

export function formatGroupSceneReply(items = []) {
  return items.map((item) => {
    const name = String(item && item.character && item.character.name || "Персонаж").trim();
    const text = String(item && item.answer || "").trim();
    return text ? name + ":\n" + text : "";
  }).filter(Boolean).join("\n\n");
}


export function buildGroupSceneKnowledgeRules() {
  return [
    "СТРОГАЯ ГРАНИЦА ЛИЧНЫХ ЗНАНИЙ: контекст каждого персонажа помечен его ID. Используй личную память, долговременную память, тайны, предпочтения и события за кадром только для соответствующего персонажа. Не переноси эти сведения в мысли, реплики или действия другого персонажа. Другой участник может знать такой факт только если он явно присутствует в общей хронологии или в его собственной памяти/контексте как уже раскрытый ему факт. Не раскрывай секрет персонажа только потому, что он виден тебе в общем входном контексте. Если знание не подтверждено для конкретного персонажа, считай, что он этого не знает.",
    "Не позволяй персонажу реагировать на частную мысль, секрет или воспоминание другого участника, пока этот факт не был явно сообщён ему в истории. Не делай из общего контекста всеведущее знание персонажей.",
  ].join("\\n");
}
