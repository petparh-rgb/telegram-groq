function tokenize(value) {
  const stopWords = new Set(["это", "как", "что", "для", "или", "при", "над", "под", "его", "ее", "они", "она", "the", "and", "for", "with", "from", "that", "this"]);
  return new Set(
    String(value || "")
      .toLocaleLowerCase("ru-RU")
      .replace(/ё/g, "е")
      .match(/[а-яa-z0-9]{3,}/giu)
      ?.map((token) => token.replace(/(иями|ями|ами|ого|ему|ому|ыми|ими|ая|яя|ое|ее|ые|ие|ой|ей|ом|ем|ам|ям|ах|ях|ов|ев|ы|и|а|я|у|ю|е|о)$/u, ""))
      .filter((token) => token.length >= 3 && !stopWords.has(token)) || []
  );
}

function normalizeMemory(value) {
  return String(value || "")
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Select a bounded, deduplicated set of a character's own memories.
 * Literal word stems improve recall across Russian grammatical forms.
 */
export function rankRelevantCharacterMemories(memories, query = "", limit = 16) {
  const queryTokens = tokenize(query);
  const seen = new Set();
  const candidates = (Array.isArray(memories) ? memories : [])
    .map((item, index) => {
      const memory = String(item?.memory || "").trim();
      const normalized = normalizeMemory(memory);
      if (!memory || !normalized || seen.has(normalized)) return null;
      seen.add(normalized);
      let overlap = 0;
      if (queryTokens.size) {
        const tokens = tokenize(memory);
        for (const token of queryTokens) {
          if (tokens.has(token)) {
            overlap += 1;
          } else if (token.length >= 5 && [...tokens].some(candidate =>
            candidate.length >= 5 && candidate.slice(0, 5) === token.slice(0, 5))) {
            overlap += 0.35;
          }
        }
      }
      const importance = Math.max(1, Math.min(5, Number(item?.importance) || 1));
      const createdAt = Date.parse(item?.created_at || "");
      return {
        ...item,
        memory,
        relevance: overlap,
        score: overlap * 20 + importance * 3,
        _recency: Number.isFinite(createdAt) ? createdAt : 0,
        _index: index,
      };
    })
    .filter(Boolean);

  const relevant = queryTokens.size
    ? candidates.filter((item) => item.relevance > 0)
    : candidates;
  // Partition directly instead of scanning the relevant array for each row.
  const fallback = queryTokens.size ? candidates
    .filter((item) => item.relevance === 0)
    .sort((a, b) => b.score - a.score || b._recency - a._recency) : [];
  const selected = [...relevant, ...fallback.slice(0, 3)];

  return selected
    .sort((a, b) => b.score - a.score || b._recency - a._recency || a._index - b._index)
    .slice(0, Math.max(1, Math.min(30, Number(limit) || 16)))
    .map(({ _recency, _index, relevance, score, ...item }) => item);
}

export { tokenize as memoryTokens };
