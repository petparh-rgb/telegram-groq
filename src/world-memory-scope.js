const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
const STORY_MARKER = /^\[story_id:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]/iu;
const normalize = value => String(value ?? "").trim();
export async function readWorldMemoryStories(db, storyIds, {worldId, chatId} = {}) {
  const world = normalize(worldId), chat = normalize(chatId);
  if (!SAFE_ID.test(world) || (chat && !SAFE_ID.test(chat))) return [];
  const ids = [...new Set(storyIds.map(normalize).filter(id => SAFE_ID.test(id)))];
  const result = [];
  for (let offset=0;offset<ids.length;offset+=50) {
    const chunk=ids.slice(offset,offset+50);
    const requested=new Set(chunk);
    const rows=await db("stories",{id:"in.("+chunk.join(",")+")",world_id:"eq."+world,
      ...(chat?{chat_id:"eq."+chat}:{}),select:"id,title,chat_id,world_id",limit:String(chunk.length)});
    if (!Array.isArray(rows)) throw new Error("Story memory scope not confirmed");
    for (const row of rows) if(requested.has(normalize(row?.id))&&normalize(row.world_id)===world&&(!chat||normalize(row.chat_id)===chat))result.push(row);
  }
  return result;
}

export async function filterWorldCharacterMemories(db, memories, scope) {
  const rows = Array.isArray(memories)?memories:[];
  const mark = row => normalize(row?.memory).match(STORY_MARKER)?.[1]?.toLowerCase();
  const ids = rows.map(mark).filter(Boolean);
  const proven = new Set((await readWorldMemoryStories(db, ids, scope)).map(row=>normalize(row.id)));
  // Editorial/autobiographical facts are not event records, and stay intact.
  // A malformed story marker is not a trusted unmarked biography.
  return rows.filter(row => {
    const text=normalize(row?.memory), source=mark(row);
    return source ? proven.has(source) : !/^\[story_id:/iu.test(text);
  });
}
