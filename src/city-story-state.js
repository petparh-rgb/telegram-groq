// An active story takes priority over a default city schedule. Story
// membership is not proof of anyone's physical location.
export async function readCityStoryState({ db, chatId, worldId }) {
  if (!worldId || !chatId) throw new Error("Missing city world scope");
  const states = await db("bot_chat_state", {
    chat_id: "eq." + String(chatId), select: "active_story_id", limit: "1",
  });
  if (!Array.isArray(states)) throw new Error("Invalid active story state");
  const storyId = states[0]?.active_story_id;
  if (!storyId) return { active: false, occupiedIds: [] };
  const stories = await db("stories", {
    id: "eq." + String(storyId), world_id: "eq." + String(worldId),
    select: "id,world_id", limit: "1",
  });
  if (!Array.isArray(stories) || !stories.some(row => String(row.id) === String(storyId) && String(row.world_id) === String(worldId))) {
    // Even an inconsistent active pointer must not permit new movement or meetings.
    return { active: true, occupiedIds: [], uncertain: true };
  }
  const members = await db("story_characters", {
    story_id: "eq." + String(storyId), select: "character_id", limit: "100",
  });
  if (!Array.isArray(members)) throw new Error("Invalid story roster");
  return { active: true, occupiedIds: [...new Set(members.map(row => String(row.character_id || "")).filter(Boolean))] };
}

export function filterCityVisitorsForStory(visitors, storyState) {
  if (storyState?.uncertain) return [];
  const occupied = new Set(storyState?.occupiedIds || []);
  // Old active stories may have no membership rows. Do not invent availability.
  if (storyState?.active && !occupied.size) return [];
  return visitors.filter(visitor => !occupied.has(String(visitor.characterId)));
}

// Browsing is read-only: it must work while a turn holds the chat lease.
// Story actions still acquire the lease and revalidate the active story.
export async function readCityStoryList({ db, chatId, worldId, readActiveId }) {
  if (!worldId || !chatId) throw new Error("Missing city world scope");
  const scope = {
    chat_id: "eq." + String(chatId), world_id: "eq." + String(worldId),
    select: "id,title,created_at",
  };
  const [rows, activeId] = await Promise.all([
    db("stories", {...scope, order:"created_at.desc", limit:"30"}),
    readActiveId(),
  ]);
  if (!Array.isArray(rows)) throw new Error("Invalid story list");
  let list = rows;
  if (activeId && !rows.some(row => String(row.id) === String(activeId))) {
    // A resumed older story (or one created during the read) may not be here.
    const active = await db("stories", {...scope, id:"eq." + String(activeId), limit:"1"});
    if (!Array.isArray(active)) throw new Error("Invalid active story lookup");
    if (active[0] && String(active[0].id) === String(activeId)) list = [active[0], ...rows.slice(0,29)];
  }
  return list.map(row => ({id:String(row.id), title:row.title, createdAt:row.created_at, active:String(row.id)===String(activeId)}));
}
