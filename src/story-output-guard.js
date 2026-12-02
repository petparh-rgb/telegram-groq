const CJK_OR_KANA = /[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]/u;

export function hasCorruptedUnicode(value) {
  const text = String(value || "");
  if (!text.trim()) return false;
  if (CJK_OR_KANA.test(text)) return true;
  return text.split(/\\s+/u).some((token) =>
    /[\\p{Script=Cyrillic}]/u.test(token)
    && /[\\p{Script=Latin}]/u.test(token)
  );
}
