function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function stripForeignSpeakerLabels(rawAnswer, foreignSpeakers = [], ownSpeaker = "") {
  let answer = String(rawAnswer || "");
  const ownName = String(ownSpeaker || "").trim().toLocaleLowerCase();
  const names = [...new Set(foreignSpeakers.map((name) => String(name || "").trim()).filter(Boolean))]
    .filter((name) => !ownName || name.toLocaleLowerCase() !== ownName);

  for (const name of names) {
    const label = new RegExp(
      "(?:^|\\n)[\\t ]*(?:\\*\\*)?" + escapeRegExp(name) +
      "[\\t ]*:[\\t ]*(?:\\*\\*)?[^\\n]*",
      "giu"
    );
    answer = answer.replace(label, "");
  }

  if (ownSpeaker) {
    const ownLabel = new RegExp(
      "^[\\t ]*(?:\\*\\*)?" + escapeRegExp(ownSpeaker) +
      "[\\t ]*:[\\t ]*(?:\\*\\*)?",
      "iu"
    );
    answer = answer.replace(ownLabel, "");
  }
  return answer.trim();
}
