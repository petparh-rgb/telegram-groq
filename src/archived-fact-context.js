import {isDeliveredStoryReply,readUnindexedWorldReplies,readWorldMemoryStories} from "./world-memory-scope.js";
import { SOFIA_LESSON_KEY_PREFIX } from "./fact-archive.js";
import { createCharacterMentionResolver } from "./character-mentions.js";

export function createArchivedFactContextLoader({
  db,
  formatStoryTranscript,
  rankRelevantArchivedFacts,
  normalizeChatId = value => String(value),
}) {
  if (typeof db !== "function") throw new TypeError("db function is required");
  if (typeof formatStoryTranscript !== "function") throw new TypeError("formatStoryTranscript function is required");
  if (typeof rankRelevantArchivedFacts !== "function") throw new TypeError("rankRelevantArchivedFacts function is required");
  if (typeof normalizeChatId !== "function") throw new TypeError("normalizeChatId function is required");

  return async function getArchivedFactContext(storyId, characterId, query = "", options = {}) {
    const characterKey = String(characterId || "").trim();
    if (!characterKey) return { context: "", directEvidence: "" };

    const chatId = options.chatId === null || options.chatId === undefined
      ? ""
      : String(normalizeChatId(options.chatId) ?? "");
    if (options.chatId !== null && options.chatId !== undefined && !chatId) return { context: "", directEvidence: "" };
    if (!storyId && !chatId) return { context: "", directEvidence: "" };

    const limit = Math.max(1, Math.min(20, Number(options.limit) || 8));
    const sourceLimit = Math.max(1, Math.min(30, Number(options.sourceLimit) || 12));
    // Query the active story and all previous stories in this authorized chat.
    // Previously, storyId took precedence and silently hid every older plot.
    async function readArchivePages(filter) {
      const rows = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const page = await db("story_fact_archive", {
          ...filter,
          select: "id,story_id,chat_id,fact,fact_key,source_message_ids,participant_ids,known_by,importance,occurred_at",
          order: "occurred_at.desc,id.desc",
          limit: String(pageSize),
          offset: String(offset),
        });
        if (!Array.isArray(page)) throw new Error("Invalid archive page");
        rows.push(...page);
        if (page.length < pageSize) return rows;
      }
    }
    // A chat-scoped scan already contains the current story. Avoid a second
    // overlapping scan and verify returned scope BEFORE deduplicating.
    const archiveRows = await readArchivePages(chatId
      ? { chat_id: `eq.${chatId}` }
      : { story_id: `eq.${String(storyId)}` });
    const factById = new Map();
    for (const row of archiveRows) {
      if (!row || typeof row !== "object" || !String(row.story_id || "").trim()) continue;
      if (chatId ? String(row.chat_id ?? "") !== chatId : String(row.story_id) !== String(storyId)) continue;
      const key = String(row.id || `${row.story_id || ""}:${row.fact_key || row.fact || ""}`);
      if (!factById.has(key)) factById.set(key, row);
    }
    let factRows = [...factById.values()].filter(row =>
      String(row.story_id || "").trim() &&
      (chatId || String(row.story_id) === String(storyId)) &&
      Array.isArray(row.known_by) && row.known_by.map(String).includes(characterKey) &&
      Array.isArray(row.source_message_ids) && row.source_message_ids.length > 0
    );
    const worldId=String(options.worldId??"").trim();
    let scopedTitles=null;
    if(worldId){
      // Check every candidate's origin before ranking: an archived world may
      // share the Telegram chat with its successor, even on a broad recall.
      scopedTitles=await readWorldMemoryStories(db,factRows.map(row=>row.story_id),{worldId,chatId});
      const provenStories=new Set(scopedTitles.map(row=>String(row.id)));
      factRows=factRows.filter(row=>provenStories.has(String(row.story_id)));
    }
    const focus = (Array.isArray(options.focusCharacters) ? options.focusCharacters : [])
      .filter(person => person?.id && person?.name).slice(0,3);
    const focusIds=new Set(focus.map(person=>String(person.id)));
    async function recentWithoutIndex() {
      const blank={context:"",directEvidence:""};
      if(!worldId||!chatId||!options.includeBaselineMemories)return blank;
      try{
        const resolveReply=focus.length?createCharacterMentionResolver([
          ...(Array.isArray(options.characters)?options.characters:[]),...focus,
        ]):null;
        const recent=await readUnindexedWorldReplies(db,{
          worldId,chatId,storyId,characterId:characterKey,limit:sourceLimit,
          ...(resolveReply?{matchReply:text=>{
            const mentioned=new Set(resolveReply(text).mentions.map(person=>person.id));
            return [...focusIds].every(id=>mentioned.has(id));
          }}:{}),
        });
        if(!recent)return blank;
        const roster=[{id:characterKey,name:options.characterName||"Персонаж"}];
        const transcript=formatStoryTranscript(recent.replies,roster,"Макс").slice(0,1600);
        const title=recent.title?" «"+recent.title+"»":"";
        return {context:(focus.length?"ПОДХОДЯЩАЯ ПРОШЛАЯ СЦЕНА":"ПРЕДЫДУЩАЯ СЦЕНА")+title+
          ": ниже только собственные сохранённые реплики. Не выдавай их за текущие события.",
          directEvidence:transcript,rankedEvidence:transcript.slice(0,900)};
      }catch{return blank;}
    }
    const resolveFact=focus.length?createCharacterMentionResolver(focus):null;
    const candidates=resolveFact?factRows.filter(row=>{
      const mentioned=new Set(resolveFact(row.fact).mentions.map(person=>person.id));
      for(const participant of Array.isArray(row.participant_ids)?row.participant_ids:[])mentioned.add(String(participant));
      return [...focusIds].every(id=>mentioned.has(id));
    }):factRows;
    let relevantFacts = rankRelevantArchivedFacts(candidates, characterKey, query, limit);
    if(focus.length&&!relevantFacts.length)relevantFacts=rankRelevantArchivedFacts(candidates,characterKey,"",Math.min(4,limit));
    // Keep a small autobiographical baseline when current wording does not
    // share literal tokens with older facts. Knowledge boundaries remain strict.
    if (!focus.length && !relevantFacts.length && options.includeBaselineMemories) {
      relevantFacts = rankRelevantArchivedFacts(factRows, characterKey, "", Math.min(4, limit));
    }
    if (!focus.length && String(options.characterName || "").trim().toLocaleLowerCase("ru-RU") === "софия") {
      const lessons = factRows.filter(item => item.fact_key?.startsWith(SOFIA_LESSON_KEY_PREFIX) &&
        Array.isArray(item.known_by) && item.known_by.map(String).includes(characterKey)).slice(0, Math.min(4, limit));
      const lessonRows = new Set(lessons.map(item => item.id || item.fact_key));
      relevantFacts = [...lessons, ...relevantFacts.filter(item => !lessonRows.has(item.id || item.fact_key))].slice(0, limit);
    }
    if (!relevantFacts.length) return recentWithoutIndex();
    // The output evidence budget must not cut off all sources for later facts.
    // Read bounded groups of source IDs, then apply the budget to proven facts.
    const sourceIdsFor = item => [...new Set(item.source_message_ids.map(String).filter(id => /^[A-Za-z0-9_-]+$/.test(id)))].slice(0, 40);
    const sourceMessageIds = [...new Set(relevantFacts.flatMap(sourceIdsFor))];
    if (!sourceMessageIds.length) return recentWithoutIndex();
    const sourceMessages = [];
    const sourceChunks = [];
    for (let offset = 0; offset < sourceMessageIds.length; offset += 50) {
      sourceChunks.push(sourceMessageIds.slice(offset, offset + 50));
    }
    // Bound concurrency and keep chunk ordering identical to sequential reads.
    for (let offset = 0; offset < sourceChunks.length; offset += 3) {
      const pages = await Promise.all(sourceChunks.slice(offset, offset + 3).map(async ids => {
        const rows = await db("messages", {
          id: `in.(${ids.join(",")})`,
          character_id: "eq."+characterKey, role: "eq.assistant", delivered_at: "not.is.null",
          select: "id,story_id,role,character_id,content,created_at,delivered_at",
          order: "created_at.asc,id.asc",
          limit: String(ids.length),
        });
        if (!Array.isArray(rows)) throw new Error("Invalid archive source page");
        const requested = new Set(ids);
        return rows.filter(row => requested.has(String(row.id)));
      }));
      for (const page of pages) sourceMessages.push(...page);
    }

    // A cited reply must belong to both the requested character AND the
    // fact's original story. A malformed cross-story reference is not proof.
    const ownSources = new Map(sourceMessages.filter(message =>
      isDeliveredStoryReply(message,characterKey)
      && String(message.story_id || "").trim()
    ).map(message => [String(message.id), message]));
    const retainedSourceIds = new Set();
    const provenFacts = [];
    for (const item of relevantFacts) {
      const matching = sourceIdsFor(item).filter(id => {
        const source = ownSources.get(id);
        return source && String(source.story_id) === String(item.story_id);
      });
      if (!matching.length) continue;
      const available = matching.find(id => retainedSourceIds.has(id)) ||
        (retainedSourceIds.size < sourceLimit ? matching[0] : null);
      if (!available) continue;
      retainedSourceIds.add(available);
      provenFacts.push(item);
    }
    relevantFacts = provenFacts;
    // Additional excerpts may be included only from facts actually retained.
    for (const item of relevantFacts) {
      for (const id of sourceIdsFor(item)) {
        if (retainedSourceIds.size >= sourceLimit) break;
        if (String(ownSources.get(id)?.story_id || "") === String(item.story_id)) retainedSourceIds.add(id);
      }
    }
    if (!relevantFacts.length) return recentWithoutIndex();

    let roster = Array.isArray(options.characters) ? [...options.characters] : [];
    const authorIds = retainedSourceIds.size ? [characterKey] : [];
    const missingAuthorIds = authorIds.filter((id) =>
      !roster.some((item) => String(item.id) === id)
    );
    if (missingAuthorIds.length) {
      try {
        const authors = await db("characters", {
          id: `in.(${missingAuthorIds.join(",")})`,
          select: "id,name",
          limit: String(missingAuthorIds.length),
        });
        roster = [...roster, ...authors];
      } catch {
        // Preserve the supplied roster; unknown authors remain explicitly labeled.
      }
    }
    if (options.characterName && !roster.some((item) => String(item.id) === characterKey)) {
      roster = [...roster, { id: characterKey, name: String(options.characterName) }];
    }

    const storyIds = [...new Set(relevantFacts.map((item) => String(item.story_id || "")).filter(Boolean))];
    let storyTitles = scopedTitles??[];
    if (scopedTitles===null&&storyIds.length) {
      try {
        storyTitles = await db("stories", {
          id: `in.(${storyIds.join(",")})`,
          select: "id,title",
          limit: String(storyIds.length),
        });
      } catch {
        storyTitles = [];
      }
    }
    const titleById = new Map(storyTitles.map((item) => [String(item.id), String(item.title || "Без названия")]));
    const context = relevantFacts.map((item) => {
      const occurredAt = item.occurred_at ? String(item.occurred_at).slice(0, 10) : "";
      const title = titleById.get(String(item.story_id || ""));
      const source = title ? ` [история: «${title}»]` : "";
      const lesson = item.fact_key?.startsWith(SOFIA_LESSON_KEY_PREFIX) ? " [Личный вывод Софии. Учитывай его, когда уместно.]" : "";
      return `- ${occurredAt ? `[${occurredAt}]` : ""}${source}${lesson} ${String(item.fact || "").trim()}`;
    }).join("\n").slice(0, 9000);

    // Never replay the full user-authored message into a character prompt.
    // Direct evidence is restricted to this character's own source messages;
    // a legacy or malformed known_by array must not widen the evidence set.
    const visibleSourceMessages = [...retainedSourceIds].map(id => ownSources.get(id))
      .sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")) || String(a.id).localeCompare(String(b.id)));
    const directEvidence = visibleSourceMessages.length
      ? formatStoryTranscript(visibleSourceMessages, roster, "Макс").slice(-6000)
      : "";
    const rankedEvidence = [...retainedSourceIds].slice(0, 5).map(id => {
      const row = ownSources.get(id);
      return formatStoryTranscript([{...row, content:String(row.content || "").slice(0,360)}], roster, "Макс");
    }).filter(Boolean).join("\n").slice(0, 1_500);
    return { context, directEvidence, rankedEvidence };
  };
}
