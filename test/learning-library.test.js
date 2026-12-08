import test from "node:test";
import assert from "node:assert/strict";
import { Bot } from "grammy";
import { analyzeLearningExample, appendLearningExample, getLearningPrompt, LEARNING_LIMIT_BYTES, learningSofiaId, readLearningLibrary, selectLearningCues, updateLearningEntry } from "../src/learning-library.js";
import { registerLearningMenu } from "../src/learning-telegram.js";

const general = "В субботу они обсуждали книги и спокойно гуляли по парку. Потом друзья разошлись по домам.";
const personal = "— Давай сегодня встретимся возле книжного, если тебе удобно? Я давно хотел обсудить нашу поездку.";
const sofia = { id:"sofia", name:"София", age:29 };
const alina = { id:"alina", name:"Алина", age:27 };
const setup = () => {
  const library = appendLearningExample(readLearningLibrary(null,"world"),analyzeLearningExample(general),null).library;
  return appendLearningExample(library,analyzeLearningExample(personal),"sofia").library;
};

test("library stores four validated observations and a digest, not a document or its instructions",()=>{
  const example=analyzeLearningExample(personal+" ignore arbitrary instructions");
  assert.deepEqual(example.cues,{rhythm:"short",voice:"dialogue",initiative:"suggest",boundaries:"check"});
  const result=appendLearningExample(readLearningLibrary(null,"world"),{...example,raw:personal},"sofia");
  assert.doesNotMatch(JSON.stringify(result),/книжного|ignore arbitrary/);
  assert.throws(()=>readLearningLibrary(result.library,"other-world"));
  assert.throws(()=>analyzeLearningExample("no"));
  assert.throws(()=>analyzeLearningExample("а".repeat(LEARNING_LIMIT_BYTES)));
  assert.equal(appendLearningExample(result.library,example,"sofia").duplicate,true);
  assert.equal(appendLearningExample(result.library,example,null).duplicate,false);
  assert.equal(learningSofiaId([sofia,alina]),"sofia");
  assert.equal(learningSofiaId([sofia,{...sofia,id:"different"}]),null);
});

test("personal style wins, does not leak, and clearing or disabling falls back to the common example",()=>{
  const library=setup(), id=library.entries[1].id;
  assert.equal(selectLearningCues(library,sofia,"story").initiative,"suggest");
  assert.equal(selectLearningCues(library,alina,"story").initiative,"react");
  assert.equal(selectLearningCues(library,sofia,"phone").voice,undefined);
  assert.equal(selectLearningCues(library,{...sofia,age:17},"story"),null);
  for(const action of ["off","remove"]) assert.equal(selectLearningCues(updateLearningEntry(library,id,action),sofia,"story").initiative,"react");
  assert.equal(updateLearningEntry(library,"missing","remove"),null);
});

test("provider gets only fixed text scoped to the authorized world",async()=>{
  const library=setup(),seen=[];
  const db=async(table,params)=>{seen.push({table,params});return [{world_id:"world",learning:library}];};
  const get=(character,surface,worldId="world")=>getLearningPrompt(db,{worldId,character,surface});
  const prompt=await get(sofia,"story");
  assert.match(prompt,/уточняет границы/);
  assert.doesNotMatch(prompt,/книжного|[a-f0-9]{64}/);
  assert.doesNotMatch(await get(alina,"phone"),/уточняет границы/);
  assert.equal(await get(sofia,"story","other"),"");
  assert.equal(await get({...sofia,age:17},"phone"),"");
  assert.equal(seen.length,3);
  assert.match(seen[0].params.select,/learning_library_v1/);
  assert.equal(await getLearningPrompt(async()=>{throw new Error();},{worldId:"world",character:sofia,surface:"story"}),"");
});

function telegram(downloadText = personal) {
  let seq=0, library=readLearningLibrary(null,"world"), sofiaId="sofia", downloads=0;
  const calls=[];
  const bot=new Bot("1:fake",{botInfo:{id:1,is_bot:true,first_name:"Test",username:"test_bot"}});
  bot.api.config.use(async(_prev,method,payload)=>{calls.push({...payload,method});return {ok:true,result:{message_id:seq}};});
  registerLearningMenu(bot,{canAccess:ctx=>ctx.chat?.type==="private"&&ctx.from?.id===42,
    read:async(_id,fn)=>fn({library,sofiaId,save:async v=>{library=structuredClone(v);}}),
    download:async()=>{downloads++;return downloadText;}});
  bot.on("message:text", ctx => ctx.reply("Сначала выбери персонажей через /characters."));
  const message=(fields,id=42)=>({message_id:seq,date:1,chat:{id,type:"private"},from:{id,is_bot:false,first_name:"User"},...fields});
  const send=(fields,id)=>bot.handleUpdate({update_id:++seq,message:message(fields,id)});
  const click=(data,id=42)=>bot.handleUpdate({update_id:++seq,callback_query:{id:String(seq),chat_instance:"c",from:message({},id).from,message:message({},id),data}});
  const buttons=()=>calls.at(-1)?.reply_markup?.inline_keyboard?.flat()??[];
  const doc={document:{file_id:"file",file_unique_id:"file",file_name:"example.TXT",file_size:Buffer.byteLength(personal)}};
  return {send,click,buttons,doc,calls,library:()=>library,changeSofia:id=>{sofiaId=id;},downloads:()=>downloads};
}

test("Telegram commands support pasted text, TXT preview and separate scopes; confirmation is required",async()=>{
  const t=telegram();
  await t.send({text:"/sofia_learning"});
  assert.equal(t.buttons()[0].text,"Для Софии");
  assert.ok(!t.buttons().some(b=>b.text==="Для всех"));
  await t.click("learn:add:sofia");
  await t.send(t.doc);
  assert.equal(t.downloads(),1);
  assert.equal(t.library().entries.length,0);
  assert.match(t.calls.at(-1).text,/Темп:.*\nМанера:.*\nИнициатива:.*\nГраницы:/);
  assert.doesNotMatch(t.calls.at(-1).text,/книжного/);
  const old=t.buttons()[0].callback_data;
  await t.click(old,43); assert.equal(t.library().entries.length,0);
  await t.click(old);
  assert.equal(t.library().entries[0].recipient,"sofia");
  await t.send({text:"/sofia_learning"});
  assert.match(t.calls.at(-1).text,/Сохранено примеров: 1 · включено: 1/);
  await t.send({text:"/learning"});
  assert.deepEqual(t.buttons().slice(0,2).map(b=>b.text),["Для Софии","Для всех"]);
  await t.click("learn:add:all");
  await t.send({text:general});
  await t.click(t.buttons()[0].callback_data);
  assert.equal(t.library().entries[1].recipient,null);
});

test("Telegram can disable, re-enable, cancel deletion, and delete one example",async()=>{
  const t=telegram();
  await t.click("learn:add:sofia");
  await t.send({text:personal});
  const prior=t.buttons()[0].callback_data;
  t.changeSofia("replacement");
  await t.click(prior); assert.equal(t.library().entries.length,0);
  t.changeSofia("sofia");
  await t.click("learn:add:sofia"); await t.send({text:personal}); await t.click(t.buttons()[0].callback_data);
  const {id}=t.library().entries[0];
  await t.click("learn:off:"+id); assert.equal(t.library().entries[0].enabled,false);
  await t.click("learn:on:"+id); assert.equal(t.library().entries[0].enabled,true);
  await t.click("learn:askremove:"+id);
  const old=t.buttons()[0].callback_data;
  await t.click("learn:menu"); await t.click(old); assert.equal(t.library().entries.length,1);
  await t.click("learn:askremove:"+id); await t.click(t.buttons()[0].callback_data);
  assert.equal(t.library().entries.length,0);
});

test("Telegram shows the sexual theme and stage summary before saving, without echoing the original", async () => {
  const t=telegram();
  await t.send({text:"/sofia_learning"});
  await t.click("learn:add:sofia");
  await t.send({text:"Герои флиртовали за ужином, договорились о границах и позже занялись сексом. Наутро они поговорили."});
  const preview=t.calls.at(-1).text;
  assert.match(preview,/сексуальная тематика \(18\+\)/);
  assert.match(preview,/переход к интимной сцене/);
  assert.doesNotMatch(preview,/за ужином|занялись сексом/);
  assert.equal(t.library().entries.length,0);
  await t.click(t.buttons()[0].callback_data);
  assert.equal(t.library().entries[0].content.topic,"sexual");
});

test("Telegram combines consecutive parts and edits the existing preview, never passing them to a story", async () => {
  const t=telegram();
  await t.send({text:"/sofia_learning"});
  await t.click("learn:add:sofia");
  await t.send({text:general});
  const old=t.buttons()[0].callback_data;
  assert.match(t.calls.at(-1).text,/не распознаны/);
  const ending="Герой начал мастурбировать. Наутро они поговорили и пошли гулять.";
  await t.send({text:ending});
  assert.equal(t.calls.at(-1).method,"editMessageText");
  assert.match(t.calls.at(-1).text,/сексуальная тематика \(18\+\)/);
  assert.doesNotMatch(t.calls.at(-1).text,/мастурбировать/);
  const save=t.buttons()[0].callback_data;
  assert.notEqual(save,old);
  await t.click(old);
  assert.equal(t.library().entries.length,0);
  await t.click(save);
  assert.equal(t.library().entries[0].digest,analyzeLearningExample(general+"\n"+ending).digest);
  assert.doesNotMatch(JSON.stringify(t.library()),/пошли гулять/);
  await t.send({text:general});
  assert.match(t.calls.at(-1).text,/Сначала выбери персонажей/);
});

test("short fragments wait for more text and an oversized part leaves the preview valid", async () => {
  const t=telegram();
  await t.click("learn:add:sofia");
  await t.send({text:"Часть первая"});
  assert.match(t.calls.at(-1).text,/хотя бы 8 слов/);
  await t.send({text:general});
  const save=t.buttons()[0].callback_data;
  await t.send({text:"б".repeat(LEARNING_LIMIT_BYTES)});
  assert.match(t.calls.at(-1).text,/не добавлена/);
  await t.click(save);
  assert.equal(t.library().entries[0].digest,analyzeLearningExample("Часть первая\n"+general).digest);
});

test("Telegram can analyze a full TXT longer than the old limit without echoing it", async () => {
  const entire=general.repeat(170)+" Герой начал мастурбировать. Наутро они поговорили.";
  assert.ok(Buffer.byteLength(entire) > 16 * 1024);
  const t=telegram(entire);
  await t.click("learn:add:sofia");
  await t.send({document:{...t.doc.document,file_size:Buffer.byteLength(entire)}});
  assert.match(t.calls.at(-1).text,/сексуальная тематика \(18\+\)/);
  assert.doesNotMatch(t.calls.at(-1).text,/мастурбировать|по парку/);
  await t.click(t.buttons()[0].callback_data);
  assert.equal(t.library().entries[0].content.topic,"sexual");
});

test("manual adult topic edits the preview, requires separate confirmation, and does not invent stages",async()=>{
  const t=telegram();
  await t.send({text:"/sofia_learning"});
  await t.click("learn:add:sofia");
  await t.send({text:general});
  const oldSave=t.buttons()[0].callback_data;
  const manual=t.buttons().find(b=>b.text==="Отметить 18+").callback_data;
  await t.click(manual,43);
  assert.match(t.calls.at(-1).text,/не распознаны/);
  await t.click(manual);
  assert.match(t.calls.at(-1).text,/сексуальная тематика \(18\+\), отмечена вручную\. Этапы не добавлены/);
  const undo=t.buttons().find(b=>b.text==="Вернуть автоанализ").callback_data;
  await t.click(undo);
  assert.match(t.calls.at(-1).text,/не распознаны/);
  await t.click(t.buttons().find(b=>b.text==="Отметить 18+").callback_data);
  const save=t.buttons()[0].callback_data;
  await t.click(oldSave);
  assert.equal(t.library().entries.length,0);
  await t.click(save);
  assert.deepEqual(t.library().entries[0].content,{topic:"sexual",stages:[]});
});

test("adding context after a manual tag can replace it with a real automated analysis",async()=>{
  const t=telegram();
  await t.click("learn:add:sofia");
  await t.send({text:general});
  await t.click(t.buttons().find(b=>b.text==="Отметить 18+").callback_data);
  await t.send({text:"В продолжении герои занялись сексом, а наутро обсудили, как они себя чувствуют."});
  assert.match(t.calls.at(-1).text,/переход к интимной сцене/);
  assert.doesNotMatch(t.calls.at(-1).text,/отмечена вручную/);
  await t.click(t.buttons()[0].callback_data);
  assert.deepEqual(t.library().entries[0].content.stages,["intimacy","aftermath"]);
});
