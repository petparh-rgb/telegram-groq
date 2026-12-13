const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
const STORY_MARKER = /^\[story_id:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]/iu;
const normalize = value => String(value ?? "").trim();
export function isDeliveredStoryReply(row,actor){
  return row?.role==="assistant"&&normalize(row.character_id)===actor&&
    typeof row.content==="string"&&row.content.trim().length>0&&
    typeof row.delivered_at==="string"&&Number.isFinite(Date.parse(row.delivered_at));
}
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

// Only reuse actual replies from the character's verified participation in
// this timeline. For a named recall, search a small window for matching
// delivered lines instead of assuming the newest scene concerns that person.
export async function readUnindexedWorldReplies(db,{worldId,chatId,storyId,characterId,limit=4,matchReply}={}){
  const world=normalize(worldId),chat=normalize(chatId),current=normalize(storyId),actor=normalize(characterId);
  if(![world,chat,actor].every(id=>SAFE_ID.test(id)) || (current&&!SAFE_ID.test(current)))return null;
  const stories=await db("stories",{chat_id:"eq."+chat,world_id:"eq."+world,
    ...(current?{id:"neq."+current}:{}),select:"id,title,chat_id,world_id",order:"created_at.desc,id.desc",limit:"12"});
  if(!Array.isArray(stories))return null;
  const recent=stories.filter(row=>SAFE_ID.test(normalize(row?.id))&&normalize(row.id)!==current&&
    normalize(row.chat_id)===chat&&normalize(row.world_id)===world).slice(0,12);
  if(!recent.length)return null;
  const links=await db("story_characters",{story_id:"in.("+recent.map(row=>row.id).join(",")+")",
    character_id:"eq."+actor,select:"story_id,character_id",limit:"12"});
  if(!Array.isArray(links))return null;
  const membership=new Set(links.filter(row=>normalize(row?.character_id)===actor).map(row=>normalize(row.story_id)));
  const focused=typeof matchReply==="function";
  const size=Math.max(1,Math.min(5,Math.trunc(Number(limit)||4)));
  const candidates=recent.filter(row=>membership.has(normalize(row.id))).slice(0,focused?3:1);
  const loaded=await Promise.all(candidates.map(async source=>{
    const scanSize=focused?10:size;
    const messages=await db("messages",{story_id:"eq."+source.id,character_id:"eq."+actor,role:"eq.assistant",
      delivered_at:"not.is.null",select:"id,story_id,role,character_id,content,created_at,delivered_at",
      order:"created_at.desc,id.desc",limit:String(scanSize)});
    if(!Array.isArray(messages))return null;
    const replies=messages.filter(row=>normalize(row?.story_id)===normalize(source.id)&&isDeliveredStoryReply(row,actor)&&
      (!focused||matchReply(normalize(row.content).slice(0,350))))
      .slice(0,size).reverse().map(row=>({...row,content:normalize(row.content).slice(0,350)}));
    return replies.length?{title:normalize(source.title).slice(0,100),replies}:null;
  }));
  return loaded.find(Boolean)||null;
}
