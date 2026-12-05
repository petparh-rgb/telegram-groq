function escapeRegExp(value) {
  return String(value).replace(/[.*+?^$|()[\]\\]/g, "\\$&");
}

function normalizeSpeakerName(value) {
  return String(value || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
}

function buildSpeakerLookup(names = []) {
  const lookup = new Map();
  for (const rawName of names) {
    const name = String(rawName || "").trim();
    if (name) lookup.set(normalizeSpeakerName(name), name);
  }
  return lookup;
}

function parseSpeakerLabel(line, speakerLookup) {
  // Accept both **Name:** and **Name**: styles, with optional inline text.
  const match = String(line || "").match(
    /^[\\t ]*(?:\\*\\*)?([^:\\n]+?)(?:\\*\\*)?[\\t ]*:[\\t ]*(?:\\*\\*)?(.*)$/u
  );
  if (!match) return null;
  const suppliedName = match[1].replace(/\\*/g, "").trim();
  const canonicalName = speakerLookup.get(normalizeSpeakerName(suppliedName));
  return canonicalName ? { name: canonicalName, content: match[2] || "" } : null;
}

export function findForeignSpeakerLabels(rawAnswer, foreignSpeakers = [], ownSpeaker = "") {
  const ownName = normalizeSpeakerName(ownSpeaker);
  const lookup = buildSpeakerLookup(foreignSpeakers);
  const found = new Set();
  for (const line of String(rawAnswer || "").split(/\\r?\\n/u)) {
    const label = parseSpeakerLabel(line, lookup);
    if (label && normalizeSpeakerName(label.name) !== ownName) found.add(label.name);
  }
  return [...found];
}

export function stripForeignSpeakerLabels(rawAnswer, foreignSpeakers = [], ownSpeaker = "") {
  const answer = String(rawAnswer || "");
  const ownName = normalizeSpeakerName(ownSpeaker);
  const lookup = buildSpeakerLookup([...foreignSpeakers, ownSpeaker]);
  const output = [];
  let skippingForeignBlock = false;

  for (const line of answer.split(/\\r?\\n/u)) {
    const label = parseSpeakerLabel(line, lookup);
    if (label) {
      const isOwnSpeaker = normalizeSpeakerName(label.name) === ownName;
      if (!isOwnSpeaker) {
        // A speaker's contribution can span multiple lines and blank lines.
        // Discard the whole block, not just its heading.
        skippingForeignBlock = true;
        continue;
      }

      skippingForeignBlock = false;
      if (label.content.trim()) output.push(label.content);
      continue;
    }

    if (skippingForeignBlock) continue;
    output.push(line);
  }

  return output.join("\\n").replace(/\\n{3,}/g, "\\n\\n").trim();
}
