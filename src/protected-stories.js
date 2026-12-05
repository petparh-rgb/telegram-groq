const PROTECTED_STORY_IDS = new Set(["65093068-5fc5-4f16-b74a-97b0a6bdda36"]);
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
  const storyId = String(story?.id || "");
  return PROTECTED_STORY_IDS.has(storyId)
    || PROTECTED_STORY_TITLES.has(normalizeStoryTitle(story?.title));
}
