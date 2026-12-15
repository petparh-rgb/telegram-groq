const canonical = value => String(value ?? "").toLocaleLowerCase("ru").replace(/ё/g,"е").trim();
const escaped = value => value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");

// Old summaries remain history. A snapshot older than the last visible NPC
// reply must not be presented as the current state when its refresh times out.
export function currentSceneSnapshot(row, previousReply) {
  const snapshotAt=Date.parse(row?.updated_at), replyAt=Date.parse(previousReply?.created_at);
  return Number.isFinite(snapshotAt) && (!previousReply || (Number.isFinite(replyAt) && snapshotAt>=replyAt))
    ? String(row?.state||"") : "";
}

export function buildSceneCastGuard(roster=[],known=[]) {
  const present=new Set(roster.flatMap(x=>[canonical(x.name),canonical(x.name).split(/\s+/u)[0]]));
  const names=[...new Set(known.flatMap(x=>[canonical(x.name),canonical(x.name).split(/\s+/u)[0]])
    .filter(x=>x.length>=3&&!present.has(x)))].sort((a,b)=>b.length-a.length);
  const name=names.map(escaped).join("|");
  const heading=name?new RegExp("^(?:[-—–*« ]*)("+name+")[* ]*:","u"):null;
  const action="вош[её]л|вошла|вход[яи]т|заход[яи]т|заш[её]л|зашла|появ(?:ил(?:ся|ась|ись)|ля(?:ется|ются))|подош[её]л|подошла|подход[яи]т|показал(?:ся|ась|ись)|прибыл[аи]?|сел[аи]?|сад[яи]тся|встал[аи]?|стоит|сидит|присоединил(?:ся|ась|ись)|открыл[аи]?|кивнул[аи]?|улыбнул(?:ся|ась)|взял[аи]?|сказал[аи]?|говорит|ответил[аи]?|констатировал[аи]?|посмотрел[аи]?|повернул(?:ся|ась)";
  const boundary="(?:^|[^\\p{L}\\p{N}_])";
  const cue="(?:вдруг |тут |затем |уже |молча |тихо |медленно |спокойно |тем временем )";
  const after=name?new RegExp(boundary+"(?:"+name+")(?=\\s)\\s+"+cue+"{0,3}(?:"+action+")(?=$|[^\\p{L}\\p{N}_])","u"):null;
  const before=name?new RegExp(boundary+"(?:"+action+")\\s+"+cue+"{0,3}(?:"+name+")(?=$|[^\\p{L}\\p{N}_])","u"):null;
  const noticed=name?new RegExp(boundary+"(?:заметил[аи]?|увидел[аи]?)\\s+(?:"+name+")а?\\s+(?:в дверях|у двери|на пороге|рядом|за спиной)(?=$|[^\\p{L}\\p{N}_])","u"):null;
  // Mentioning a person in speech, a question or a remembered incident is
  // not a claim that the person is taking part in the current scene.
  const quoted=/«[^»]*»|"[^"]*"|„[^“]*“/gu;
  return function confine(text, fallback) {
    if(!name)return text;
    const source=String(text??"");
    const introduced=source.split(/(?<=[.!?…])\s+|\n+/u).some(fragment=>{
      const original=canonical(fragment);
      if(heading.test(original))return true;
      if(/^(?:[—–-]\s+|«|")/u.test(original)&&/[?]\s*[»"]?$/u.test(original))return false;
      const clean=original.replace(quoted," ");
      if(/вчера|в прошлый раз|помню,|вспомнил[аи]?,|говорил[аи]?, что|рассказал[аи]?, что/u.test(clean))return false;
      return after.test(clean)||before.test(clean)||noticed.test(clean);
    });
    return introduced ? fallback : text;
  };
}

export function sceneCastInstruction(roster=[],player="Макс") {
  return "СОСТАВ ТЕКУЩЕЙ СЦЕНЫ (подтверждено игрой): "+[player,...roster.map(x=>x.name)].filter(Boolean).join(", ")+". Остальных можно упоминать как отсутствующих. Не вводи их в действие и не давай им реплик без подтверждённого вступления через игру. Воспоминания, черновые планы и старые ответы не меняют этот список.";
}


// A saved contribution owns one voice. Recognize actual direct-speech
// attribution, not an ordinary reference to someone else's earlier words.
export function hasOtherSceneVoice(text, names=[]) {
  const name=[...new Set(names.map(canonical).filter(Boolean))].map(escaped).join("|");
  if(!name)return false;
  const attribution=new RegExp("(?:^|[^\\p{L}\\p{N}_])(?:"+name+")\\s+(?:сказал[аи]?|ответил[аи]?|спросил[аи]?|произнес(?:ла)?|прошептал[аи]?)\\s*:\\s*[«\"—–]","u");
  return String(text??"").split(/(?<=[.!?…])\s+|\n+/u).some(part=>{
    const line=canonical(part);
    return !/вчера|в прошлый раз|помню,|вспомнил[аи]?,/u.test(line)&&attribution.test(line);
  });
}

// In multi-character scenes direct speech must be marked and any narration
// must anchor its subject in the actual speaker. A role label alone is not
// evidence that an unmarked first-person narrator is that person.
export function sceneVoiceFormat(name, multiple) {
  if(!multiple)return "";
  return "ФОРМАТ РЕПЛИКИ: пиши только за персонажа "+name+
    ". Каждую строку его прямой речи начинай с «, либо с длинного тире. Действия пиши отдельным абзацем от третьего лица, начиная его с имени "+name+
    ". Не используй «я» в описании действия, не описывай новые действия других и не вставляй чужую прямую речь. Не добавляй заголовок с именем.";
}

export function hasUnownedSceneParagraph(text, actor, otherNames=[]) {
  const name=[canonical(actor),canonical(actor).split(/\s+/u)[0]].filter(Boolean).map(escaped).join("|");
  if(!name)return true;
  if(hasOtherSceneVoice(text,otherNames))return true;
  const own=new RegExp("^(?:"+name+")(?=\\s|[,.:!?—–])","u");
  const others=otherNames.map(canonical).filter(Boolean).map(escaped).join("|");
  const otherTag=others?new RegExp("[—–]\\s*(?:(?:сказал[аи]?|ответил[аи]?|спросил[аи]?|произнес(?:ла)?)\\s+(?:"+others+")|(?:"+others+")\\s+(?:сказал[аи]?|ответил[аи]?|спросил[аи]?|произнес(?:ла)?))(?=$|[^\\p{L}\\p{N}_])","u"):null;
  return String(text??"").split(/\n+/u).map(part=>canonical(part).replace(/^\*{1,2}|\*{1,2}$/gu,"").trim()).filter(Boolean).some(line=>
    otherTag?.test(line) || (!/^(?:«[^»]+»|"[^"]+"|[—–]\s*\S)/u.test(line)&&!own.test(line))
  );
}
