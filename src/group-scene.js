export function normalizeStoryGenerationMode(value) {
  return value === "group" ? "group" : "individual";
}

export function parseGroupSceneOutput(raw, characters = []) {
  const text = String(raw || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("JSON object not found");
  let parsed;
  try { parsed = JSON.parse(text.slice(start, end + 1)); } catch { throw new Error("Invalid JSON"); }
  if (!Array.isArray(parsed?.contributions)) throw new Error("contributions must be an array");
  const expected = new Set(characters.map((character) => String(character.id)));
  if (!expected.size) throw new Error("No active characters");
  const seen = new Set();
  const contributions = [];
  for (const item of parsed.contributions) {
    const id = String(item?.character_id ?? "");
    let content = String(item?.text ?? "").trim();
    if (!expected.has(id)) throw new Error("Unknown character ID");
    if (seen.has(id)) throw new Error("Duplicate character contribution");
    if (/^\s*(?:Макс|ПОЛЬЗОВАТЕЛЬ)\s*:/imu.test(content)) throw new Error("Player dialogue label is not allowed");
    const author = characters.find((character) => String(character.id) === id);
    const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\    const content = String(item?.text ?? "").trim();
    if (!expected.has(id)) throw new Error("Unknown character ID");
    if (seen.has(id)) throw new Error("Duplicate character contribution");
    if (!content || content.length > 5000) throw new Error("Empty or oversized contribution");
    if (/^\s*(?:Макс|ПОЛЬЗОВАТЕЛЬ)\s*:/imu.test(content)) throw new Error("Player dialogue label is not allowed");
    seen.add(id);
    contributions.push({ character_id: id, text: content });");
    const ownLabel = new RegExp("^\\s*(?:\\*\\*)?" + escapeRegExp(author?.name || "") + "\\s*:\\s*(?:\\*\\*)?", "iu");
    content = content.replace(ownLabel, "").trim();
    for (const other of characters) {
      if (String(other.id) === id || !other.name) continue;
      const foreignLabel = new RegExp("(?:^|\\n)\\s*(?:\\*\\*)?" + escapeRegExp(other.name) + "\\s*:", "iu");
      if (foreignLabel.test(content)) throw new Error("Foreign character dialogue label is not allowed");
    }
    if (!content || content.length > 5000) throw new Error("Empty or oversized contribution");
    seen.add(id);
    contributions.push({ character_id: id, text: content });
  }
  if (seen.size !== expected.size) throw new Error("A character contribution is missing");
  return characters.map((character) => contributions.find((item) => item.character_id === String(character.id)));
}

export function formatGroupSceneReply(items = []) {
  return items.map((item) => {
    const name = String(item?.character?.name || "Персонаж").trim();
    const text = String(item?.answer || "").trim();
    return text ? name + ":\n" + text : "";
  }).filter(Boolean).join("\n\n");
}