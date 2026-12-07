// Narrow, deterministic checks at the delivery boundary. Do not infer
// character identity from arbitrary prose or treat a short greeting as a loop.
function normalize(text) {
  return String(text || "").normalize("NFKC").toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е").replace(/[\u200B-\u200D\uFEFF]/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function substantial(text) {
  return text.length >= 15 && text.split(" ").length >= 3;
}

function segments(text) {
  return String(text || "").normalize("NFKC").split(/[\n.!?…;。！？；]+/u).map(normalize).filter(substantial);
}

export function findDeliveryDuplicate(text, priorReplies = []) {
  const full = normalize(text);
  const ownSegments = segments(text);
  const seen = new Set();
  for (const part of ownSegments) {
    if (seen.has(part)) return "repeated_segment";
    seen.add(part);
  }
  if (!substantial(full)) return null;
  // Detect an exact duplicated entire block even when the model omits sentence
  // boundaries. Short acknowledgements and partial echoes are not loops.
  const words = full.split(" ");
  if (words.length >= 12 && words.length % 2 === 0) {
    const half = words.length / 2;
    if (words.slice(0, half).every((word, i) => word === words[i + half])) return "repeated_segment";
  }
  for (const prior of priorReplies.slice(-12)) {
    const normalized = normalize(prior);
    if (substantial(normalized) && normalized === full) return "repeated_reply";
  }
  return null;
}

// Speaker headings are structural markers, not every mention of a name.
// Recognize Markdown heading/list/quote prefixes and both colon positions
// inside or outside bold/italic labels. Names are compared literally.
function speakerKey(name) {
  return String(name || "").normalize("NFKC").trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
}

export function hasForeignSpeakerHeading(text, ownName, foreignNames = []) {
  const own = speakerKey(ownName);
  const foreign = new Set(foreignNames.map(speakerKey).filter(name => name && name !== own));
  if (!foreign.size) return false;
  for (const line of String(text || "").split(/\r?\n/u)) {
    const heading = line.normalize("NFKC").replace(/^[\t ]*(?:(?:>{1,3}|#{1,6}|[-–—•]|\d+[.)])[\t ]+)*/u, "").trimStart();
    const label = heading.match(/^(?:\*{1,3}|_{1,3})?([^:\n*_|]{1,120}?)(?:\*{1,3}|_{1,3})?[\t ]*[:：]/u);
    if (label && foreign.has(speakerKey(label[1]))) return true;
  }
  return false;
}
