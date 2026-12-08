export function ownerAdultDefault(flag, privateOwner) {
  return flag === "true" && privateOwner === true;
}

export function newStoryAdultFields(defaultEnabled, explicitMode, { profanity, style } = {}) {
  const adult = typeof explicitMode === "boolean" ? explicitMode : defaultEnabled === true;
  return { adult_mode: adult, profanity_level: adult ? profanity || "moderate" : null,
    adult_scene_style: adult ? style || "auto" : null };
}

export function parseAdultModeArgument(argument) {
  const value = typeof argument === "string" ? argument.trim().toLowerCase() : "";
  if (!value || value === "on") return true;
  if (value === "off") return false;
  return null;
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
    profanity: story.profanity_level, style: story.adult_scene_style,
  }) : { adult_mode: false };
  const rows = await patch(story, update);
  if (!Array.isArray(rows) || rows.length !== 1 || String(rows[0]?.id) !== String(story.id)
    || rows[0].adult_mode !== enabled) throw new Error("Unconfirmed adult mode update");
  return { status: "changed", story: { ...story, ...update } };
}
