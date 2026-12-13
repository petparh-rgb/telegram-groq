import {resolveCharacterMentions} from "./character-mentions.js";

const normalize=value=>String(value??"").trim();
const safeId=value=>/^[A-Za-z0-9_-]{1,80}$/.test(value);
const normalizeWords=value=>normalize(value).toLocaleLowerCase("ru-RU").replace(/ё/g,"е").replace(/\s+/gu," ");

// A simple yes/no attendance question only. Questions about what happened,
// a different scene, or hypothetical plans stay on the normal dialogue path.
export function phoneAttendanceName(query){
  const text=normalizeWords(query).replace(/[?.!]+$/u,"");
  const prefix=String.raw`(?:(?:ты )?(?:вспомнил(?:а)?|забыл(?:а)?|помнишь)[, :?]*(?:что )?)?`;
  const name=String.raw`([\p{L}]+(?:[- ][\p{L}]+){0,2}?)`;
  const tail=String.raw`(?: там)?(?: или нет)?`;
  return text.match(new RegExp("^"+prefix+"был[аи]? (?:ли )?"+name+tail+"$","u"))?.[1]
    ||text.match(new RegExp("^"+prefix+name+" был[аи]?"+tail+"$","u"))?.[1]||"";
}

// A player can refer back to a witnessed scene without phrasing it as a
// yes/no attendance question. Recover the named participant, not the action.
export function phoneWitnessedSceneName(query){
  const text=normalizeWords(query).replace(/[?.!]+$/u,"");
  if(text.includes("*"))return "";
  const name=text.match(/(?:^|[\s,.])(?:я )?(?:вспомнил[аи]?|помню|помнишь)[,\s]+(?:про\s+|то[,\s]+)?(?:что[,\s]+)?было\s+(?:у тебя\s+)?с\s+([\p{L}]+(?:[- ][\p{L}]+){0,2}?)\s+(?:на моих глазах|при мне)$/u)?.[1]||"";
  return name.split(/\s+/u).some(word=>["и","или","не","без"].includes(word))?"":name;
}

export async function readPhoneStoryAttendance(db,{chatId,worldId,characterId,storyId,query}={}){
  const witnessName=phoneWitnessedSceneName(query);
  const asked=phoneAttendanceName(query)||witnessName;
  const chat=normalize(chatId),world=normalize(worldId),caller=normalize(characterId),linked=normalize(storyId);
  if(!asked||![chat,world,caller].every(safeId)||(linked&&!safeId(linked)))return null;
  const scoped=await db("stories",{chat_id:"eq."+chat,world_id:"eq."+world,
    ...(linked?{id:"eq."+linked}:{}),select:"id,chat_id,world_id",order:"created_at.desc,id.desc",limit:linked?"1":"12"});
  if(!Array.isArray(scoped))return null;
  const stories=scoped.filter(row=>safeId(normalize(row?.id))&&normalize(row.chat_id)===chat&&normalize(row.world_id)===world&&(!linked||normalize(row.id)===linked)).slice(0,12);
  if(!stories.length)return null;
  const callerLinks=await db("story_characters",{story_id:"in.("+stories.map(row=>row.id).join(",")+")",
    character_id:"eq."+caller,select:"story_id,character_id",limit:"12"});
  if(!Array.isArray(callerLinks))return null;
  const selected=stories.find(row=>callerLinks.some(link=>normalize(link.story_id)===String(row.id)&&normalize(link.character_id)===caller));
  if(!selected)return null;
  const selectedId=String(selected.id);
  const links=await db("story_characters",{story_id:"eq."+selectedId,select:"story_id,character_id",limit:"30"});
  const ids=[...new Set((Array.isArray(links)?links:[]).filter(row=>normalize(row.story_id)===selectedId)
    .map(row=>normalize(row.character_id)).filter(safeId))];
  if(!ids.includes(caller)||ids.length<2)return null;
  const people=await db("characters",{id:"in.("+ids.join(",")+")",select:"id,name,gender",limit:String(ids.length)});
  const roster=(Array.isArray(people)?people:[]).filter(row=>ids.includes(normalize(row.id)));
  const match=resolveCharacterMentions(asked,roster);
  const other=match.mentions.length===1&&!match.ambiguous.length?match.mentions[0]:null;
  if(!other||other.id===caller||normalizeWords(other.matchedText)!==asked)return null;
  const readReplies=id=>db("messages",{story_id:"eq."+selectedId,character_id:"eq."+id,role:"eq.assistant",
    delivered_at:"not.is.null",select:"story_id,character_id,role,content,delivered_at",
    order:"created_at.desc,id.desc",limit:id===caller?"24":"1"});
  const [ours,theirs]=await Promise.all([readReplies(caller),readReplies(other.id)]);
  const delivered=(row,id)=>normalize(row?.story_id)===selectedId&&normalize(row.character_id)===id&&
    row.role==="assistant"&&Number.isFinite(Date.parse(row.delivered_at))&&Boolean(normalize(row.content));
  if(!(Array.isArray(theirs)&&theirs.some(row=>delivered(row,other.id))))return null;
  if(!(Array.isArray(ours)&&ours.some(row=>delivered(row,caller)&&
    resolveCharacterMentions(row.content,roster).mentions.some(person=>person.id===other.id))))return null;
  const gender=normalizeWords(roster.find(row=>String(row.id)===other.id)?.gender);
  return {name:other.name,gender:/^(female|женщина|женский|ж)$/.test(gender)?"female":"male",storyId:selectedId,...(witnessName?{witnessRecall:true}:{})};
}

export function formatPhoneStoryAttendance(attendance,linked=false){
  if(!attendance)return null;
  if(attendance.witnessRecall)return "Да, помню, "+attendance.name+" "+(attendance.gender==="female"?"была":"был")+" в той сцене со мной. Что именно ты вспомнил, Макс?";
  return "Да, помню. В " + (linked ? "этой" : "последней нашей") +
    " истории с нами " + (attendance.gender === "female" ? "была " : "был ") + attendance.name + ".";
}
