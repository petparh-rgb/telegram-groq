const PROTECTED_STORY_TITLES = new Set(["ждущий песик"]);

export function normalizeStoryTitle(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[^а-яa-z0-9]+/giu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function isProtectedStory(story) {
  return PROTECTED_STORY_TITLES.has(normalizeStoryTitle(story?.title));
}
