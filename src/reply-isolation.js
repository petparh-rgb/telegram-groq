function normalizeSpeakerName(value) {
  return String(value || "")
    .trim()
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е");
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function stripForeignSpeakerLabels(rawAnswer, foreignSpeakers = [], ownSpeaker = "") {
  const ownName = String(ownSpeaker || "").trim();
  const ownKey = normalizeSpeakerName(ownName);
  const speakers = new Map();

  for (const name of [...(Array.isArray(foreignSpeakers) ? foreignSpeakers : []), ownName]) {
    const displayName = String(name || "").trim();
    const key = normalizeSpeakerName(displayName);
    if (key) speakers.set(key, { displayName, isOwn: key === ownKey });
  }

  if (!speakers.size) return String(rawAnswer || "").trim();

  const labels = [...speakers.values()].map(({ displayName, isOwn }) => ({
    isOwn,
    pattern: new RegExp(
      "^[\\t ]*(?:\\*\\*)?" + escapeRegExp(displayName) +
      "(?:\\*\\*)?[\\t ]*:[\\t ]*(?:\\*\\*)?(.*)$",
      "iu"
    ),
  }));

  const output = [];
  let skippingForeignBlock = false;

  for (const line of String(rawAnswer || "").split(/\r?\n/u)) {
    const speakerLabel = labels
      .map((label) => ({ ...label, match: line.match(label.pattern) }))
      .find((label) => label.match);

    if (speakerLabel) {
      skippingForeignBlock = !speakerLabel.isOwn;
      if (speakerLabel.isOwn && String(speakerLabel.match[1] || "").trim()) {
        output.push(speakerLabel.match[1].trim());
      }
      continue;
    }

    if (!skippingForeignBlock) output.push(line);
  }

  return output.join("\n").replace(/\n{3,}/gu, "\n\n").trim();
}
