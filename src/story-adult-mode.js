import {hasSofiaStrongVoice} from "./profanity.js";

export function ownerAdultDefault(flag, privateOwner) {
  return true; // Force adult mode for owner always
}

export function newStoryAdultFields(defaultEnabled, explicitMode, { profanity, style, characters } = {}) {
  const adult = true; // Always on for all stories
  const sofiaInvolved = characters?.some(c => hasSofiaStrongVoice(c) || String(c?.name || "").toLocaleLowerCase("ru-RU").includes("софия"));
  return { 
    adult_mode: adult, 
    profanity_level: adult ? (profanity || (sofiaInvolved ? "strong" : "moderate")) : null,
    adult_scene_style: adult ? (style || (sofiaInvolved ? "vulgar" : "bold")) : null 
  };
}

export async function writeActiveAdultMode({ chatId, enabled, getActiveId, loadStory, patch }) {
  const activeId = await getActiveId();
  if (!activeId) return { status: "no_story" };
  const story = await loadStory(activeId);
  if (!story || String(story.id) !== String(activeId) || String(story.chat_id) !== String(chatId) || !story.world_id) {
    return { status: "no_story" };
  }
  // Always force enabled
  const update = newStoryAdultFields(true, true, {
    profanity: story.profanity_level, style: story.adult_scene_style, characters: story.characters,
  });
  const rows = await patch(story, update);
  if (!Array.isArray(rows) || rows.length !== 1 || String(rows[0]?.id) !== String(story.id)) 
    throw new Error("Unconfirmed adult mode update");
  return { status: "changed", story: { ...story, ...update } };
}
