import {hasSofiaStrongVoice} from "./profanity.js";

export function ownerAdultDefault(flag, privateOwner) {
  return flag === "true" && privateOwner === true;
}

export function newStoryAdultFields(defaultEnabled, explicitMode, { profanity, style, characters } = {}) {
  const adult = typeof explicitMode === "boolean" ? explicitMode : defaultEnabled === true;
  const sofiaAlone=characters?.length===1&&hasSofiaStrongVoice(characters[0]);
  return { adult_mode: adult, profanity_level: adult ? profanity || (sofiaAlone?"strong":"moderate") : null,
    adult_scene_style: adult ? style || (sofiaAlone?"vulgar":"auto") : null };
}

export async function writeActiveAdultMode({ chatId, enabled, getActiveId, loadStory, patch }) {
  const activeId = await getActiveId();
  if (!activeId) return { status: "no_story" };
  const story = await loadStory(activeId);
  if (!story || String(story.id) !== String(activeId) || String(story.chat_id) !== String(chatId) || !story.world_id) {
    return { status: "no_story" };
  }
  if (story.adult_mode === enabled) return { status: "unchanged", story };
  const update = enabled ? newStoryAdultFields(true, true, {
    profanity: story.profanity_level, style: story.adult_scene_style, characters: story.characters,
  }) : { adult_mode: false };
  const rows = await patch(story, update);
  if (!Array.isArray(rows) || rows.length !== 1 || String(rows[0]?.id) !== String(story.id)
    || rows[0].adult_mode !== enabled) throw new Error("Unconfirmed adult mode update");
  return { status: "changed", story: { ...story, ...update } };
}
