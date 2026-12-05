function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSpeaker(value) {
  return String(value || "").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
}

export function stripForeignSpeakerLabels(rawAnswer, foreignSpeakers = [], ownSpeaker = "") {
  const lines = String(rawAnswer || "").split(/\r?\n/u);
  const ownName = String(ownSpeaker || "").trim();
  const foreignNames = [...new Set(
    foreignSpeakers
      .map((name) => String(name || "").trim())
      .filter(Boolean)
  )].filter((name) => normalizeSpeaker(name) !== normalizeSpeaker(ownName));

  const allNames = [...new Set([...(ownName ? [ownName] : []), ...foreignNames])];
  if (!allNames.length) return lines.join("\n").trim();

  const alternatives = allNames
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  const speakerLine = new RegExp(
    "^[\\t ]*(?:\\*\\*)?(" + alternatives + ")[\\t ]*:[\\t ]*(?:\\*\\*)?(.*)$",
    "iu"
  );
  const ownLabel = ownName
    ? new RegExp("^[\\t ]*(?:\\*\\*)?" + escapeRegExp(ownName) + "[\\t ]*:[\\t ]*(?:\\*\\*)?", "iu")
    : null;
  const foreignSet = new Set(foreignNames.map(normalizeSpeaker));

  const result = [];
  let skippingForeignBlock = false;

  for (const line of lines) {
    if (!line.trim()) {
      // Blank lines are formatting, not proof that the next paragraph belongs
      // to the intended character. Keep skipping until an explicit speaker
      // label establishes a safe boundary.
      if (!skippingForeignBlock) result.push(line);
      continue;
    }

    const match = line.match(speakerLine);
    if (skippingForeignBlock) {
      // Only a new explicit speaker label ends a foreign speaker's block.
      if (!match) continue;
      skippingForeignBlock = false;
    }

    if (match && foreignSet.has(normalizeSpeaker(match[1]))) {
      skippingForeignBlock = true;
      continue;
    }

    if (ownLabel && ownLabel.test(line)) {
      result.push(line.replace(ownLabel, ""));
    } else {
      result.push(line);
    }
  }

  return result.join("\n").trim();
}
