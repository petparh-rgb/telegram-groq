import test from "node:test";
import assert from "node:assert/strict";
import { analyzeLearningContent, describeLearningContent, readLearningContent } from "../src/learning-content.js";
import { analyzeLearningExample, appendLearningExample, getLearningPrompt, getSofiaBackgroundLearning, readLearningLibrary, updateLearningEntry } from "../src/learning-library.js";

const example = "Они флиртовали за ужином. Один предложил остаться. Другой спросил: тебе комфортно? Потом они занялись сексом. Наутро обсудили, как они себя чувствовали.";

test("distinguishes sexual content, romance, and plain dialogue without storing excerpts", () => {
  const result = analyzeLearningExample(example);
  assert.deepEqual(result.content, {topic:"sexual",stages:["leadup","invitation","check","intimacy","aftermath"]});
  assert.match(describeLearningContent(result.content), /сексуальная тематика \(18\+\)/);
  assert.doesNotMatch(JSON.stringify(result), /ужином|как они себя чувствовали/);
  assert.equal(analyzeLearningContent("Она флиртовала и предложила встретиться в кафе.").topic, "romance");
  assert.equal(analyzeLearningContent("Они поговорили о музыке и разошлись по домам.").topic, "other");
  assert.equal(analyzeLearningContent("В этом рассказе нет секса и герои не занимались сексом.").topic, "other");
  assert.equal(analyzeLearningContent("Близость их взглядов помогла быстро закончить проект.").topic, "other");
  assert.deepEqual(analyzeLearningContent("Секс и разврат"), {topic:"sexual", stages:[]});
  assert.throws(()=>readLearningContent({topic:"sexual",stages:["произвольная строка"]}));
  assert.throws(()=>readLearningContent({topic:"sexual",stages:["aftermath"]}));
});

test("reupload updates an old duplicate without changing the saved ID or whether it is enabled", () => {
  const report=analyzeLearningExample(example);
  const old=appendLearningExample(readLearningLibrary(null,"world"),{...report,content:undefined},"sofia").library;
  const id=old.entries[0].id;
  const disabled=updateLearningEntry(old,id,"off");
  const result=appendLearningExample(disabled,report,"sofia");
  assert.equal(result.upgraded,true);
  assert.equal(result.library.entries.length,1);
  assert.equal(result.library.entries[0].id,id);
  assert.equal(result.library.entries[0].enabled,false);
  assert.equal(result.library.entries[0].content.topic,"sexual");
  assert.equal(appendLearningExample(result.library,report,"sofia").duplicate,true);
});

test("adult structure hints are restricted to adult mode, same scope, and enabled examples", async () => {
  const character={id:"sofia",name:"София",age:28};
  const neutral=analyzeLearningExample("В городе шёл дождь. София открыла книгу и приготовила чай для гостя.");
  const sexual=analyzeLearningExample(example);
  const common=appendLearningExample(readLearningLibrary(null,"world"),sexual,null).library;
  let stored=appendLearningExample(common,neutral,character.id).library;
  const prompt=(overrides={})=>getLearningPrompt(async()=>[{world_id:"world",learning:stored}],{character,worldId:"world",surface:"story",adultMode:true,...overrides});
  assert.doesNotMatch(await prompt(),/СТРУКТУРЕ СЦЕНЫ/,"common content does not override personal examples");
  stored=appendLearningExample(stored,sexual,character.id).library;
  assert.match(await prompt(),/СТРУКТУРЕ СЦЕНЫ 18\+/);
  assert.doesNotMatch(await prompt({adultMode:false}),/СТРУКТУРЕ СЦЕНЫ/);
  assert.match(await prompt({surface:"phone"}),/СТРУКТУРЕ СЦЕНЫ 18\+/);
  assert.doesNotMatch(await prompt(),/за ужином|занялись сексом/);
  stored=updateLearningEntry(stored,stored.entries.at(-1).id,"off");
  assert.doesNotMatch(await prompt(),/СТРУКТУРЕ СЦЕНЫ/);
});

test("direct actions reveal the theme even without general labels and preserve sequence", () => {
  assert.deepEqual(analyzeLearningContent("Герой начал мастурбировать. Она поцеловала его уже позже. Наутро они поговорили."),
    { topic:"sexual", stages:["intimacy","aftermath"] });
  assert.equal(analyzeLearningContent("Он не стал мастурбировать и вернулся к работе.").topic,"other");
  assert.equal(analyzeLearningContent("В справочнике написали о слове «мастурбировать».").topic,"other");
  assert.equal(analyzeLearningContent("Она поцеловала его возле дома.").topic,"romance");
});

test("reupload replaces an incorrect negative result without a duplicate or disabling changes", () => {
  const result=analyzeLearningExample("После разговора герой начал мастурбировать. Наутро они спокойно поговорили об увиденном.");
  let library=appendLearningExample(readLearningLibrary(null,"world"),{...result,content:{topic:"other",stages:[]}},"sofia").library;
  const original=library.entries[0].id;
  library=updateLearningEntry(library,original,"off");
  const refreshed=appendLearningExample(library,result,"sofia");
  assert.equal(refreshed.upgraded,true);
  assert.equal(refreshed.library.entries.length,1);
  assert.equal(refreshed.library.entries[0].id,original);
  assert.equal(refreshed.library.entries[0].enabled,false);
  assert.equal(refreshed.library.entries[0].content.topic,"sexual");
  assert.equal(appendLearningExample(refreshed.library,result,"sofia").duplicate,true);
});

test("the library accumulates older confirmed examples and chooses a representative existing sequence", async () => {
  const character={id:"sofia",name:"София",age:28};
  const source = analyzeLearningExample(example);
  let library=readLearningLibrary(null,"world");
  const add=(i,agreed) => {
    const report={...source,digest:i.toString(16).padStart(64,"0"),
      cues:{...source.cues,rhythm:agreed?"short":"flowing"},
      content:{topic:"sexual",stages:agreed?["leadup","intimacy","aftermath"]:["check","intimacy"]}};
    library=appendLearningExample(library,report,character.id).library;
  };
  for(let i=1;i<=6;i++)add(i,true);
  for(let i=7;i<=10;i++)add(i,false);
  const generate = (surface="story",adultMode=true) => getLearningPrompt(async()=>[{world_id:"world",learning:library}],{
    worldId:"world",character,surface,adultMode});
  const prompt = await generate();
  assert.match(prompt,/короткие, ясные фразы/);
  assert.match(prompt,/флирт или нарастание напряжения → переход к интимной сцене → реакция или разговор после близости/);
  assert.doesNotMatch(prompt,/уточнение желания или границ → переход/);
  assert.match(await generate("phone"),/короткие, ясные фразы/);
  assert.doesNotMatch(await generate("phone",false),/ОРИЕНТИР ПО СТРУКТУРЕ/);
  for(const entry of library.entries.slice(0,3))library=updateLearningEntry(library,entry.id,"off");
  assert.match(await generate(),/более плавный, развёрнутый ритм/);
  assert.match(await generate(),/уточнение желания или границ → переход к интимной сцене/);
});

test("theme-only examples do not erase other examples’ known structure",async()=>{
  const character={id:"sofia",name:"София",age:28};
  const first=analyzeLearningExample(example);
  const short=analyzeLearningExample("Второй пример для стиля, в котором упоминаются только секс и разврат.");
  let library=appendLearningExample(readLearningLibrary(null,"world"),first,null).library;
  library=appendLearningExample(library,short,null).library;
  assert.deepEqual(short.content.stages,[]);
  assert.match(await getLearningPrompt(async()=>[{world_id:"world",learning:library}],{
    worldId:"world",character,surface:"story",adultMode:true}),/ОРИЕНТИР ПО СТРУКТУРЕ СЦЕНЫ/);
});

test("context catches direct narration without topic words or named acts, but not unrelated or clinical anatomy",()=>{
  assert.deepEqual(analyzeLearningContent("Он придвинулся к анусу партнёра и начал входить. Наутро они поговорили."),
    {topic:"sexual",stages:["intimacy","aftermath"]});
  assert.equal(analyzeLearningContent("Врач вставил датчик в анус пациента во время осмотра.").topic,"other");
  assert.equal(analyzeLearningContent("Он не стал медленно входить в анус партнёра.").topic,"other");
  assert.equal(analyzeLearningContent("Он вошёл в дом. На листе был рисунок с подписью «анус».").topic,"other");
  assert.equal(analyzeLearningContent("Он вошёл в комнату и поприветствовал остальных гостей.").topic,"other");
});

test("Sofia’s offscreen guidance is scoped, skips occupied cast and uses structure only for a valid current encounter", () => {
  const sofia={id:"sofia",name:"София",age:28}, anna={id:"anna",name:"Анна",age:29};
  const source=analyzeLearningExample(example);
  let library=appendLearningExample(readLearningLibrary(null,"world"),source,"sofia").library;
  library=appendLearningExample(library,analyzeLearningExample("В саду они долго обсуждали цветы и выбирали подарок для знакомого."),"anna").library;
  library.entries[0].raw="Частный исходный рассказ";
  const guide=(options={})=>getSofiaBackgroundLearning(library,{worldId:"world",characters:[sofia,anna],...options});
  assert.match(guide(),/ОРИЕНТИРЫ ТОЛЬКО ДЛЯ СОФИИ/);
  assert.match(guide(),/Подсказка о реакции не снижает/);
  assert.doesNotMatch(guide(),/Частный исходный рассказ|за ужином|ОРИЕНТИР ПО СТРУКТУРЕ/);
  assert.equal(guide({worldId:"other"}),"");
  assert.equal(guide({characters:[anna]}),"");
  assert.equal(guide({occupiedIds:["sofia"]}),"");
  const encounter={sofiaId:"sofia",participants:[{id:"anna"}],intimate:true,endedAt:null};
  assert.match(guide({encounter}),/Только для уже подтверждённой встречи Софии/);
  assert.doesNotMatch(guide({encounter,occupiedIds:["anna"]}),/ОРИЕНТИР ПО СТРУКТУРЕ/);
  assert.doesNotMatch(guide({encounter:{...encounter,endedAt:"done"}}),/ОРИЕНТИР ПО СТРУКТУРЕ/);
  library=updateLearningEntry(library,library.entries[0].id,"off");
  assert.equal(guide({encounter}),"","another character's private example is never a fallback for Sofia");
});

test("in conversations with Max the library guides Sofia, not Max or other characters", async () => {
  const sofia={id:"sofia",name:"София",age:28}, anna={id:"anna",name:"Анна",age:29};
  const library=appendLearningExample(readLearningLibrary(null,"world"),analyzeLearningExample(example),null).library;
  const get=(character,surface)=>getLearningPrompt(async()=>[{world_id:"world",learning:library}],{
    worldId:"world",character,surface,interactionWithPlayer:true});
  for(const surface of ["story","phone"]) {
    assert.match(await get(sofia,surface),/Не решай и не говори за Макса/);
    assert.doesNotMatch(await get(anna,surface),/в собственных словах и решениях Софии/);
  }
});
