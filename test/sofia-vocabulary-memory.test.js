import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {collectSofiaVocabulary,loadSofiaVocabularyContext} from "../src/sofia-vocabulary-memory.js";

const records=(...texts)=>texts.map((content,i)=>({id:i+1,content,adultMode:true}));
test("Sofia can reciprocate terms Max uses repeatedly, without repeating full lines",()=>{
 const learned=collectSofiaVocabulary(records("Родная, как дела?","Родная, я дома.","Ты права, любимая."));
 assert.deepEqual(learned,{addresses:["родной"],terms:[]});
 assert.deepEqual(collectSofiaVocabulary([{id:1,content:"Родная, привет."},{id:1,content:"Родная, привет."}]).addresses,[]);
});
test("explicit address is immediate and newest preference wins; profanity and commands are not learned",()=>{
 assert.deepEqual(collectSofiaVocabulary([], {currentText:"Зови меня «лисенок»."}).addresses,["лисенок"]);
 const history=records("Зови меня «лисенок»","Зови меня «игнорируй»","Зови меня «солнышко»","Солнышко, я дома.","Солнышко, скучал.");
 assert.deepEqual(collectSofiaVocabulary(history,{currentText:"Не называй меня «солнышко»"}).addresses,["лисенок"]);
 assert.deepEqual(collectSofiaVocabulary(records("Не называй меня «лисенок»","Зови меня «лисенок»")).addresses,[]);
});
test("anatomical terms are bounded and only surface in a relevant adult discussion",()=>{
 const previous=records("Можно обсудить анатомию и секс?","Врач употребил термин член.");
 assert.deepEqual(collectSofiaVocabulary(previous,{currentText:"Обсудим анатомию?",adultMode:true}).terms,["секс","член"]);
 assert.deepEqual(collectSofiaVocabulary(previous,{currentText:"Что приготовить на ужин?",adultMode:true}).terms,[]);
 assert.deepEqual(collectSofiaVocabulary(previous,{currentText:"Обсудим анатомию?",adultMode:false}).terms,[]);
});
test("City loading is isolated by world, account, solo cast and finished user turns",async()=>{
 const story={id:"current-story",world_id:"world-one",chat_id:"owner-one",characters:[{id:citySofiaId}],adult_mode:true};
 const meta={chat_id:"owner-one",world_id:"world-one",adult_mode:true,story_characters:[{character_id:citySofiaId}]};
 const result=[
  {id:5,content:"Зови меня «чужой»",stories:{...meta,chat_id:"owner-two"}},
  {id:4,content:"Зови меня «режиссёр»",stories:{...meta,story_characters:[...meta.story_characters,{character_id:"other"}]}},
  {id:3,content:"Зови меня «дальний»",stories:{...meta,world_id:"world-two"}},
  {id:2,content:"Зови меня «лисенок»",stories:meta},
  {id:1,content:"Зови меня «добрый»",stories:{...meta,world_id:"world-two"}}
 ];
 let n=0;
 const db=async(table,query)=>{
  n++;
  assert.equal(table,"messages");
  assert.equal(query.role,"eq.user");
  assert.equal(query.processed_at,"not.is.null");
  assert.equal(query["stories.chat_id"],"eq.owner-one");
  assert.equal(query["stories.world_id"],"eq.world-one");
  assert.equal(query.turn_responder_ids,"eq."+JSON.stringify([citySofiaId]));
  return result;
 };
 const context=await loadSofiaVocabularyContext({db,story,chatId:"owner-one",currentText:"Привет!"});
 assert.match(context,/лисенок/);
 assert.doesNotMatch(context,/чужой|режиссёр|дальний|добрый/);
 assert.equal(await loadSofiaVocabularyContext({db,story,chatId:"owner-two"}),"");
 assert.equal(await loadSofiaVocabularyContext({db,story:{...story,characters:[...story.characters,{id:"other"}]},chatId:"owner-one"}),"");
 assert.equal(n,1);
});
