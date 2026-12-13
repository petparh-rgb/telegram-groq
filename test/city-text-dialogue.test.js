import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {createCityTextDialogue,cityTextDialogueInput,readGeneratedCityText} from "../src/city-text-dialogue.js";
import {appendCityText} from "../src/city-text-inbox.js";
import {createCityTextRuntime} from "../src/city-text-runtime.js";
const artem="0129819b-5b1b-4509-bca6-8b4fc08f99ca", worldId="chat-test";
const roster=[{id:citySofiaId,name:"София",age:28},{id:artem,name:"Артём",age:30}];
const cityMs=Date.parse("2026-12-09T12:00Z");
const payload={recipient:citySofiaId,message:"Я испёк сырники на завтрак.",nonce:"b7a6457b-17e5-4e8f-aad5-49f836669572"};
const args={worldId,roster,cityMs,realMs:cityMs,payload};
const completion=text=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify({text})}}]});

test("dialogue uses only this peer's recent direct chat, validated public facts, and a distinct Sofia voice",()=>{
 let world=appendCityText({...args,world:{},senderId:artem,recipientId:"max",eventKey:"private:1",text:"Артём: не раскрывать пароль."});
 world=appendCityText({...args,world,senderId:citySofiaId,recipientId:"max",eventKey:"own:1",text:"Я как раз хотела утром кофе."});
 world=appendCityText({...args,world,senderId:artem,recipientId:citySofiaId,eventKey:"private:2",text:"Это приват между жителями."});
 const added={...world,per_character:{[citySofiaId]:{public_location_id:"cafepatio",public_location_at:new Date(cityMs).toISOString(),private_zone_id:"secret-room"}}};
 const input=cityTextDialogueInput({...args,world:added,profile:{personality:"Тепло шутит.",secrets:"Личные заметки"}});
 const data=JSON.parse(input.messages[1].content);
 assert.match(input.messages[0].content,/жена Макса/);
 assert.match(input.messages[0].content,/уровень ненормативной лексики: жёсткий/);
 assert.doesNotMatch(cityTextDialogueInput({...args,world:added,payload:{...payload,recipient:artem}}).messages[0].content,/уровень ненормативной лексики: жёсткий/);
 assert.equal(data.персонаж.характер,"Тепло шутит.");
 assert.deepEqual(data.недавняяПереписка,[{автор:"София",текст:"Я как раз хотела утром кофе."}]);
 assert.equal(data.публичноеМестоПодтверждено,null);
 assert.doesNotMatch(input.messages[1].content,/пароль|приват|Личные заметки|secret-room/);
 assert.equal(readGeneratedCityText(completion("О, к моему кофе! Оставишь мне два?"),input),"О, к моему кофе! Оставишь мне два?");
 for(const text of ["Я как раз хотела утром кофе.","Черновик реплики Софии полностью соответствует правилам.",
  "Макс: Это я покупаю машину.","Деньги поступили.","<think>Сейчас подумаю.</think>"]){
  assert.equal(readGeneratedCityText(completion(text),input),null,text);
 }
});

const fake=({complete,loadSavedStory,profile=async()=>null,timeoutMs,world={}}={})=>{
 let row={world_id:worldId,world_state:world,updated_at:new Date(cityMs-1000).toISOString()}, locked=false, calls=0;
 const generateDialogue=createCityTextDialogue({complete:async messages=>{
  assert.equal(locked,false,"the provider must not block transactional City writes");calls++;
  return complete(messages,calls);
 },loadProfile:profile,timeoutMs,loadSavedStory});
 const runtime=createCityTextRuntime({db:async(_table,q,method,body)=>{
  if(method==="PATCH"){
   assert.equal(q.updated_at,"eq."+row.updated_at);
   row={...row,...structuredClone(body)};
  }
  return [structuredClone(row)];
 },loadRoster:async()=>roster,resolveWorldId:async()=>worldId,withChatLock:async(_,action)=>{
  assert.equal(locked,false);locked=true;try{return await action();}finally{locked=false;}
 },isAuthorized:x=>x==="authorized",generateDialogue,financeEnabled:()=>true,now:()=>cityMs});
 return {send:p=>runtime("authorized",p),get:()=>runtime("authorized"),read:()=>row.world_state,calls:()=>calls};
};

test("provider downtime saves Max's turn without a fake answer, and retry fills once without another copy",async()=>{
 const x=fake({complete:(_m,index)=>index===1?Promise.reject(Error("down")):completion("Сырники? Мне уже хочется домой к тебе.")});
 const first=await x.send(payload);
 assert.equal(first.replyDelayed,true);
 assert.deepEqual(first.threads[0].messages.map(m=>m.text),[payload.message]);
 const afterReload=await x.get();
 assert.deepEqual(afterReload.pendingReplies[payload.recipient],{message:payload.message,nonce:payload.nonce});
 const second=await x.send({...afterReload.pendingReplies[payload.recipient],recipient:payload.recipient});
 assert.equal(second.replyDelayed,undefined);
 assert.deepEqual(second.threads[0].messages.map(m=>m.text),[payload.message,"Сырники? Мне уже хочется домой к тебе."]);
 const third=await x.send(payload);
 assert.equal(third.threads[0].messages.length,2);
 assert.equal(x.calls(),2);
});

test("location and money requests use committed facts, not a fictional provider reply",async()=>{
 const x=fake({complete:()=>{throw Error("must not reach model");},world:{per_character:{
  [citySofiaId]:{public_location_id:"cafe",public_location_at:new Date(cityMs).toISOString()}}}});
 const location=await x.send({...payload,message:"Ты где?"});
 assert.equal(location.threads[0].messages.at(-1).text,"Я в кафе, Макс.");
 const finance=await x.send({...payload,nonce:"4a4997df-0737-4e88-9a9d-b8044abb55ef",message:"Тебе нужны деньги?"});
 assert.equal(finance.moneyRequests[0].kind,"cash");
 assert.equal(finance.moneyRequests[0].status,"pending");
 assert.equal(x.read().living_world_city_economy,undefined);
 assert.equal(x.calls(),0);
});

test("the inbox uses the same restaurant evidence in questions and ordinary replies",async()=>{
 const world={per_character:{[citySofiaId]:{public_location_id:"restaurant",public_location_at:new Date(cityMs-420000).toISOString()}}};
 const x=fake({world,complete:messages=>{
  assert.match(messages[0].content,/ТВОЁ МЕСТО СЕЙЧАС: Ресторан/iu);
  return completion("Сижу дома, отдыхаю. А ты где?");
 }});
 const answer=await x.send({...payload,message:"Как вечер?"});
 assert.equal(answer.threads[0].messages.at(-1).text,"Я сейчас в ресторане. А ты где?");
 assert.doesNotMatch(JSON.stringify(x.read().city_text_inbox),/сижу дома/iu);
 const direct=await x.send({...payload,message:"Ты сейчас дома?",nonce:"e0925bb0-4b0d-4c8c-a853-9d0bfa5862de"});
 assert.equal(direct.threads[0].messages.at(-1).text,"Я в ресторане, Макс.");
 assert.equal(x.calls(),1);
 const input=cityTextDialogueInput({...args,world});
 assert.equal(readGeneratedCityText(completion("Я дома, деньги поступили."),input),null);
 assert.equal(readGeneratedCityText(completion("Я дома."),{...input,priorReplies:["Я сейчас в ресторане."]}),null);
});

test("the inbox discards a stale location while writing, then retries with fresh facts",async()=>{
 const actor={public_location_id:"restaurant",public_location_at:new Date(cityMs).toISOString()};
 const x=fake({world:{per_character:{[citySofiaId]:actor}},complete:()=>{
  actor.public_location_id="park";
  return completion("Я в ресторане.");
 }});
 const first=await x.send(payload);
 assert.equal(first.replyDelayed,true);
 assert.deepEqual(first.threads[0].messages.map(m=>m.text),[payload.message]);
 const next=await x.send(payload);
 assert.deepEqual(next.threads[0].messages.map(m=>m.text),[payload.message,"Я сейчас в парке."]);
 assert.equal(x.calls(),2);
});

test("timed out generation leaves conversation unlocked and can be retried",async()=>{
 const x=fake({complete:()=>new Promise(()=>{}),timeoutMs:8});
 const first=await x.send(payload);
 assert.equal(first.replyDelayed,true);
 assert.equal(first.threads[0].messages.length,1);
});

test("Sofia's direct chat rewrites a general order instead of storing a commanding reply",async()=>{
 const x=fake({complete:(messages,index)=>{
  assert.match(messages[0].content,/покладистость/iu);
  return completion(index===1?"Макс, сходи за шампанским.":"Хочешь шампанского? Могу сама за ним сходить.");
 }});
 const result=await x.send({...payload,message:"Как отметим праздник?"});
 assert.equal(x.calls(),2);
 assert.equal(result.threads[0].messages.at(-1).text,"Хочешь шампанского? Могу сама за ним сходить.");
 const repeated=fake({complete:()=>completion("Ничего не знаю. Принеси мне ключи.")});
 const delayed=await repeated.send(payload);
 assert.equal(delayed.replyDelayed,true);
 assert.equal(delayed.threads[0].messages.length,1);
});

test("a saved-story question in City texts gets scoped personal evidence, including a retry and follow-up",async()=>{
 const evidence="В лодке остался мой синий компас.",asked=[],inputs=[];
 const x=fake({loadSavedStory:async scope=>{asked.push(scope);return evidence;},
  complete:async(messages,i)=>{
   inputs.push(JSON.parse(messages[1].content));
   if(i===1)throw Error("provider unavailable");
   return completion(i===2?"Да, я оставила компас в лодке.":"Он был синим.");
  }});
 const first={...payload,message:"Помнишь наш компас?"};
 await x.send(first);await x.send(first);
 await x.send({...first,message:"А потом?",nonce:"b7a6457b-17e5-4e8f-aad5-49f836669573"});
 assert.equal(inputs.length,3);
 assert.ok(inputs.every(data=>data.моиПрошлыеИстории===evidence));
 assert.equal(asked.length,3);
 assert.ok(asked.every(a=>a.worldId===worldId&&a.chatId==="authorized"&&a.character.id===citySofiaId&&a.query===first.message));
 assert.doesNotMatch(JSON.stringify(x.read()),/В лодке остался мой синий компас/);
});

test("a past whereabouts question reaches stored replies while current location stays on the verified path",async()=>{
 const world={per_character:{[citySofiaId]:{public_location_id:"cafe",public_location_at:new Date(cityMs).toISOString()}}};
 for(const message of ["Помнишь, где ты оставила компас?","Ты где тогда была в прошлой истории?","Где ты его оставила, помнишь?"]){
  const x=fake({world,loadSavedStory:async()=>"Синий компас остался в лодке.",
   complete:messages=>{
    assert.match(JSON.parse(messages[1].content).моиПрошлыеИстории,/компас остался в лодке/);
    return completion("Тогда я оставила его в лодке.");
   }});
  const result=await x.send({...payload,message});
  assert.equal(result.threads[0].messages.at(-1).text,"Тогда я оставила его в лодке.",message);
 }
 for(const message of ["Где ты сейчас?","Помнишь, где ты сейчас?","Помнишь, где ты была? А ты где?"]){
  const x=fake({world,complete:()=>completion("Неверный ответ.")});
  const result=await x.send({...payload,message});
  assert.equal(result.threads[0].messages.at(-1).text,"Я в кафе, Макс.",message);
  assert.equal(x.calls(),0);
 }
});

test("whereabouts in the past, future or about a different person do not reveal the current speaker's place",async()=>{
 const world={per_character:{[citySofiaId]:{public_location_id:"restaurant",public_location_at:new Date(cityMs).toISOString()}}};
 for (const [message,answer] of [
  ["Где ты была утром?","Я дома была утром."],
  ["Ты где сегодня ужинала?","Я уже рассказывала об ужине."],
  ["Где ты будешь завтра?","Я дома буду вечером."],
  ["Где сейчас Алина?","Я не знаю, где она."],
  ["Ты где работаешь?","Я работаю в офисе."],
 ]){
  const x=fake({world,complete:()=>completion(answer)});
  const result=await x.send({...payload,message});
  assert.equal(result.threads[0].messages.at(-1).text,answer,message);
  assert.equal(x.calls(),1);
 }
});
