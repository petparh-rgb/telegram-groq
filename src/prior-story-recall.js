import {resolveCharacterMentions} from "./character-mentions.js";
const storyMarker = /^\[story_id:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]/iu;
const normalize = value => String(value ?? "").trim();

/** A direct question about the previous story, not a generic prompt to continue. */
export function asksAboutPreviousStory(query) {
  return /(?:прошл|предыдущ|последн)[а-яё]{0,4}\s+(?:(?:наш|тво|мо)[а-яё]{0,4}\s+)?истори[а-яё]{0,4}(?![а-яё])/iu.test(normalize(query));
}

export function asksForStoryRecall(query) {
  const text=normalize(query).slice(0,2000);
  return asksAboutPreviousStory(text)||
    /(?:^|[^\p{L}])(?:напомни(?:те)?|вспомни(?:те)?|помнишь|помните|напомнишь|вспоминаешь)(?=$|[^\p{L}])/iu.test(text);
}

export function prepareStoryRecall(query,characters=[],ownId=null) {
  const text=normalize(query);
  if(!asksForStoryRecall(text))return {query:text,focusCharacters:[]};
  const {mentions,ambiguous}=resolveCharacterMentions(text.slice(0,2000),characters);
  const own=String(ownId??"");
  const focusCharacters=ambiguous.length?[]:mentions.filter(person=>person.id!==own).slice(0,3).map(({id,name})=>({id,name}));
  return {query:[text,...focusCharacters.map(person=>person.name)].join(" "),focusCharacters};
}

export function focusedStoryEvidence(archive,previous,focused=false) {
  const content=normalize(previous||(focused?[archive?.context?.slice(0,480),archive?.rankedEvidence].filter(Boolean).join("\n"):""));
  if(!content)return "";
  return "ПОДТВЕРЖДЁННАЯ ПАМЯТЬ ДЛЯ ТЕКУЩЕГО ВОПРОСА. Опирайся на уместные факты и собственные реплики. Не принимай прошлое за текущую сцену и не додумывай отсутствующие детали.\n"+
    content.replace(/\[\[(?:KEEP:[A-Z_]+|\/KEEP)\]\]/gu,"").slice(0,1240);
}

/**
 * Long-term rows are pointers, not evidence. Verify the source story's world
 * and chat, then only use actual stored replies by this one character.
 */
export async function readPreviousStoryEvidence({ db, story, character, query, formatTranscript }) {
  const chat = normalize(story?.chat_id), world = normalize(story?.world_id);
  const own = normalize(character?.id), active = normalize(story?.id);
  if (!chat || !world || !own || !active || !asksAboutPreviousStory(query)) return "";
  const records = await db("character_long_term_memories", {
    character_id: "eq." + own, select:"character_id,memory",
    order:"created_at.desc,id.desc", limit:"30",
  });
  const ids = [...new Set((Array.isArray(records) ? records : [])
    .filter(row => normalize(row.character_id) === own)
    .map(row => normalize(row.memory).match(storyMarker)?.[1])
    .filter(id => id && id !== active))];
  if (!ids.length) return "";

  const previous = await db("stories", {
    id:"in.("+ids.join(",")+")", chat_id:"eq."+chat, world_id:"eq."+world,
    select:"id,chat_id,world_id,title", limit:String(ids.length),
  });
  const allowed = new Map((Array.isArray(previous) ? previous : [])
    .filter(row => normalize(row.chat_id) === chat && normalize(row.world_id) === world)
    .map(row => [normalize(row.id), row]));
  const lastId = ids.find(id => allowed.has(id));
  if (!lastId) return "";
  const last = allowed.get(lastId);
  const rows = await db("messages", {
    story_id:"eq."+lastId, character_id:"eq."+own, role:"eq.assistant",
    select:"id,story_id,character_id,role,content,created_at", order:"created_at.desc,id.desc", limit:"8",
  });
  const messages = (Array.isArray(rows) ? rows : []).filter(row =>
    normalize(row.story_id) === lastId && normalize(row.character_id) === own &&
    row.role === "assistant" && normalize(row.content)
  ).slice(0,4).reverse().map(row => ({...row, content:normalize(row.content).slice(0,280)}));
  if (!messages.length) return "";
  return [
    "ПРЕДЫДУЩАЯ ИСТОРИЯ С ЭТИМ ПЕРСОНАЖЕМ: «" + normalize(last.title).slice(0,100) + "».",
    "Сохранённые собственные реплики (прошлое, не продолжение текущей сцены):",
    formatTranscript(messages,[character],"Макс"),
  ].join("\n");
}
