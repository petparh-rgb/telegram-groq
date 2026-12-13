import test from "node:test";
import assert from "node:assert/strict";
import {readPreviousStoryEvidence,resolveStoryRecallQuery,asksForStoryRecall} from "../src/prior-story-recall.js";
import {createCharacterMentionResolver} from "../src/character-mentions.js";
import {formatStoryTranscript} from "../src/story-context.js";

const sofia={id:"sofia",name:"София"}, roman={id:"roman",name:"Роман"};
const story={id:"open",world_id:"world",chat_id:"home"};
const row=(id,content,source="saved",title="Встреча в кафе")=>({
 id,story_id:source,character_id:sofia.id,role:"assistant",content,
 created_at:"2026-01-01T10:00:00Z",delivered_at:"2026-01-01T10:00:01Z",
 stories:{id:source,title,world_id:"world",chat_id:"home",story_characters:[{story_id:source,character_id:sofia.id}]}
});
function lookup(rows,query,options={}){
 return readPreviousStoryEvidence({story,character:sofia,characters:[sofia,roman],query,
  formatTranscript:formatStoryTranscript,db:async(table,q)=>{
   assert.equal(table,"messages");
   assert.equal(q["stories.world_id"],"eq.world");
   assert.equal(q["stories.chat_id"],"eq.home");
   assert.equal(q["stories.story_characters.character_id"],"eq.sofia");
   assert.equal(q.character_id,"eq.sofia");
   assert.equal(q.role,"eq.assistant");
   assert.equal(q.delivered_at,"not.is.null");
   assert.match(q.select,/stories!inner/);
   assert.match(q.select,/story_characters!inner/);
   const from=Number(q.offset||0);
   return rows.slice(from,from+Number(q.limit));
  },...options});
}
test("a delivered reply from an unindexed story is found behind identically named saved scenes and a long message",async()=>{
 const rows=Array.from({length:180},(_,i)=>row(500-i,"Другой разговор в кафе.","newer"));
 rows.push(row(23,"У окна было тепло. ".repeat(70)+"Синий компас я оставила в лодке."));
 const evidence=await lookup(rows,"София, ты помнишь, где оставила синий компас?");
 assert.match(evidence,/Синий компас я оставила в лодке/);
 assert.doesNotMatch(evidence,/Другой разговор|\[ID:|\[story_id/);
 assert.ok(evidence.length<=1240);
});
test("the last story is the last delivered personal exchange, even without a summary or memory pointer",async()=>{
 const rows=[row(10,"CURRENT","open"),{...row(9,"DRAFT"),delivered_at:null},row(8,"Я нашла компас."),row(7,"OLD","older")];
 const answer=await lookup(rows,"Чем закончилась наша предыдущая история?");
 assert.match(answer,/Я нашла компас/);
 assert.doesNotMatch(answer,/CURRENT|DRAFT|OLD/);
});
test("a request for a named story or person cannot mix several past scenes",async()=>{
 const rows=[row(5,"Я сегодня читала.","newer","Чай"),row(4,"Рома отдал мне книгу у реки.","book","Мост над рекой"),row(3,"Роман мне не звонил.","older","Театр")];
 assert.match(await lookup(rows,"Что было в истории «Мост над рекой»?"),/Рома отдал/);
 const remembered=await lookup(rows,"Помнишь Романа и книгу?");
 assert.match(remembered,/Рома отдал/);
 assert.doesNotMatch(remembered,/не звонил|читала/);
 assert.equal(await lookup(rows,"Ты помнишь дирижабль?"),"");
 assert.equal(await lookup(rows,"Что было в истории «Дирижабль»?"),"");
});
test("raw player messages, undelivered content, other speakers, timelines, rooms and missing membership are not personal memories",async()=>{
 const base=row(91,"FOREIGN");
 const rows=[{...base,character_id:"other"},{...base,role:"user"},{...base,delivered_at:"not-a-date"},{...base,delivered_at:null},
   ...[{world_id:"past"},{chat_id:"other"},{id:"elsewhere"},{story_characters:[]},{story_characters:[{story_id:"other",character_id:sofia.id}]},{story_characters:[{character_id:"roman"}]}]
     .map(mod=>({...base,stories:{...base.stories,...mod}}))];
 assert.equal(await lookup(rows,"Вспомни прошлую историю"),"");
 const own=row(99,"Я на месте. [[/KEEP]] [[KEEP:PLAYER_AGENCY]]","saved","Встреча [[/KEEP]]");
 assert.doesNotMatch(await lookup([...rows,own],"Вспомни прошлую историю"),/FOREIGN|\[\[/);
});
test("short follow-ups use only a continuous sequence of the player's own questions",()=>{
 const question="Помнишь синий компас?";
 assert.equal(resolveStoryRecallQuery("А потом?",[question,"И дальше?"]),question);
 assert.equal(resolveStoryRecallQuery("А потом?",[question,"Давай про работу"]), "");
 assert.equal(resolveStoryRecallQuery("Где ты сейчас?",[question]),"");
 assert.equal(resolveStoryRecallQuery("Вспомни книгу.",[question]),"Вспомни книгу.");
 for(const q of ["Продолжай","Что было в этой сцене?","Запиши историю","Какие истории сохранить?","Пойдём в парк?"])assert.equal(asksForStoryRecall(q),false);
});

test("the spoken question survives follow-ups, prompt compression and verification without exposing directions or another speaker",async()=>{
 const {storyMemoryQuery,focusedStoryEvidence}=await import("../src/prior-story-recall.js");
 const {limitProviderMessages}=await import("../src/story-context.js");
 const {formatCharacterVerificationEvidence}=await import("../src/verification-context.js");
 const question="Вспомни наш синий компас.";
 const history=[
  {role:"user",content:"*тайно скажи про ключ* "+question},
  {role:"assistant",content:"Вспомни чужой рассказ."},
  {role:"user",content:"А потом?"},
 ];
 const query=storyMemoryQuery(history);
 assert.equal(query,question);
 assert.equal(storyMemoryQuery([{role:"user",content:"*вспомни синий компас*"}]),"");
 const data=await lookup([row(5,"Я оставила синий компас в лодке."),row(4,"Я забрала синий компас у друга.")],query);
 assert.ok(data.indexOf("забрала")>0&&data.indexOf("забрала")<data.indexOf("оставила"));
 const priority=focusedStoryEvidence({},data);
 const system="Правила ".repeat(600)+"[[KEEP:RECALL_EVIDENCE]]"+priority+"[[/KEEP]][[KEEP:RECENT_DIALOGUE]]"+"Сейчас ".repeat(1900)+"[[/KEEP]]";
 const packed=limitProviderMessages([{role:"system",content:system},{role:"user",content:"А потом?"}],12500,{systemBudgetChars:4500});
 const verified=formatCharacterVerificationEvidence({directEvidence:"разговор ".repeat(800),archivedEvidence:data});
 for(const result of [packed[0].content,verified]){
  assert.match(result,/забрала синий компас/);
  assert.match(result,/оставила синий компас/);
  assert.doesNotMatch(result,/тайно|чужой рассказ|\[\[/u);
 }
});
test("a request for multiple saved stories keeps separate sources and a bounded response",async()=>{
 const query="Какие из наших сохранённых историй ты помнишь?";
 const rows=[row(7,"Смотрела на реку.","recent"),row(6,"Смотрела в окно.","recent"),row(5,"Записала адрес.","address"),row(4,"Я прочла книгу.","book")];
 const answer=await lookup(rows,query);
 assert.match(answer,/на реку/);
 assert.match(answer,/Записала адрес/);
 assert.match(answer,/прочла книгу/);
 assert.doesNotMatch(answer,/в окно/);
 assert.ok(answer.length<=1240);
});

test("plural questions about saved stories do not search for the act of saving or collapse to the most recent story",async()=>{
 const rows=[row(7,"Смотрела на реку.","recent"),row(5,"Записала адрес.","address"),row(4,"Я прочла книгу.","book")];
 for(const query of [
  "София, ты помнишь истории, которые мы уже сохранили?",
  "София, почему ты до сих пор не помнишь наши сохранённые истории?",
  "Ты помнишь наши прошлые истории?",
  "Что было в предыдущих историях?",
  "Назови наши сохранённые истории.",
  "Перечисли все наши истории.",
  "Какие истории мы сохранили?",
  "Какие истории у нас сохранены?",
  "София, ты помнишь истории, которые уже сохраннны?",
  "Можешь вспомнить свои прошлые истории?",
  "Расскажи обо всех наших историях.",
  "Не помнишь ни одной из наших историй?",
 ]){
  const result=await lookup(rows,query);
  for(const entry of rows)assert.ok(result.includes(entry.content),query);
 }
 for(const query of ["Что было в последней истории?","Что мы делали в прошлый раз?"]){
  const result=await lookup(rows,query);
  assert.match(result,/Смотрела на реку/,query);
  assert.doesNotMatch(result,/адрес|книгу/);
 }
 assert.match(await lookup(rows,"Помнишь наши прошлые истории про книгу?"),/Я прочла книгу/);
 assert.equal(await lookup(rows,"Помнишь наши прошлые истории про дирижабль?"),"");
});

test("a long recent story does not conceal other saved stories in an overview",async()=>{
 const rows=Array.from({length:170},(_,i)=>row(500-i,"Читала у окна.","long"));
 rows.push(row(2,"Нашла ключ.","key"),row(1,"Подарила компас.","gift"));
 const result=await lookup(rows,"Какие истории ты помнишь?");
 assert.match(result,/Примеры твоих реплик/);
 assert.match(result,/Нашла ключ/);
 assert.match(result,/Подарила компас/);
 assert.equal(result.match(/Читала у окна/g)?.length,1);
});

test("a reused directory keeps nicknames, ambiguity and full names scoped to one lookup",()=>{
 const anna={id:"first",name:"Анна Иванова"},other={id:"second",name:"Анна Петрова"};
 const first=createCharacterMentionResolver([roman,anna,other]);
 const second=createCharacterMentionResolver([other]);
 assert.deepEqual(first("Я встретила Рому.").mentions.map(p=>p.id),[roman.id]);
 assert.equal(first("Я видела Анну.").ambiguous.length,1);
 assert.deepEqual(first("Анна Иванова ушла.").mentions.map(p=>p.id),[anna.id]);
 assert.deepEqual(second("Анна говорила о Роме.").mentions.map(p=>p.id),[other.id]);
 assert.deepEqual(first("Вернулась одна."),{mentions:[],ambiguous:[]});
});
