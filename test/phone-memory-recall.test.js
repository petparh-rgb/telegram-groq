import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const phone = readFileSync(new URL("../src/phone.js", import.meta.url), "utf8");
const bot = readFileSync(new URL("../src/bot.js", import.meta.url), "utf8");

test("phone turn refreshes memory with current message before generating reply", () => {
  const turn = phone.slice(phone.indexOf("async function handleCallMessageNow"), phone.indexOf("async function showHeldCallsNow"));
  assert.match(turn, /await getCharacterMemoryContext\(\s*call\.character\.id, ctx\.chat\.id, call\.story, String\(message \|\| ""\)\s*\)/);
  assert.match(turn, /generateCharacterReplySafely\([\s\S]*?turnMemoryContext,/);
});
test("phone memory loader forwards query to personal and archived recall", () => {
  const start = bot.indexOf("getCharacterMemoryContext: async");
  const loader = bot.slice(start, bot.indexOf("getRelationshipSettingsContext:", start));
  assert.match(loader, /getWorldIdForChat\(chatId\)/);
  assert.match(loader, /worldLife.getCharacterContext\(worldId, characterId, query, memoryCharacter\)/);
  assert.match(loader, /getLongTermMemories\(characterId, query, worldId, chatId\)/);
  assert.match(loader, /getArchivedFactContext\(memoryStory\?\.id \|\| null, characterId, query,/);
});

import { formatPhoneResidentRelationships, extractPhoneResidentRelationships } from "../src/phone-resident-relationships.js";
test("phone relationship context is outgoing, world scoped and canonical",()=>{
 const residents=[{id:"a",name:"Анна"},{id:"b",name:"Борис"}];
 const rows=[{character_id:"a",target_character_id:"b",relationship:"Персональный тренер"},{character_id:"b",target_character_id:"a",relationship:"Чужая запись"},{character_id:"a",target_character_id:"c",relationship:"Другой мир"}];
 const facts=formatPhoneResidentRelationships("a",residents,rows);
 assert.match(facts,/Борис: Персональный тренер/);
 assert.doesNotMatch(facts,/Чужая запись|Другой мир/);
 assert.equal(formatPhoneResidentRelationships("c",residents,rows),"");
 assert.equal(extractPhoneResidentRelationships("other\n\n"+facts+"\n\nnext"),facts);
 assert.match(bot,/formatPhoneResidentRelationships\(characterId, residents, rows\)/);
 assert.match(phone,/extractPhoneResidentRelationships\(characterMemoryContext\)/);
});

test("owner-set relationship facts survive a long call and reach generation and verification",async()=>{
 const {readPhoneTrialRelationshipBlock,extractPhoneTrialRelationshipBlock}=await import("../src/phone-resident-relationships.js");
 const {citySofiaId}=await import("../src/city-sofia-wardrobe.js");
 const {cityArtemId,cityVladId,cityDmitryId}=await import("../src/city-story-compositions.js");
 const worldId="city",realMs=1780000000000;
 const trial={worldId,version:1,active:true,sharedKnowledge:true,startedAt:realMs-1,partnerIds:[cityArtemId,cityVladId,cityDmitryId]};
 const db=async(table,query)=>{
  assert.equal(table,"bot_world_states");
  assert.deepEqual(query,{world_id:"eq.city",select:"trial:world_state->city_sofia_relationship_trial",limit:"1"});
  return [{trial}];
 };
 const block=await readPhoneTrialRelationshipBlock({db,worldId,actorId:citySofiaId,realMs});
 assert.match(block,/Артём, Влад и Дмитрий — мои любовники/);
 assert.match(block,/важнее старых обозначений/);
 const context=block+"\n\n"+"Старый журнал. ".repeat(1200);
 assert.equal(extractPhoneTrialRelationshipBlock(context),block);
 assert.equal(extractPhoneTrialRelationshipBlock("Старый журнал:\n\n"+block),"");
 const artem=await readPhoneTrialRelationshipBlock({db,worldId,actorId:cityArtemId,realMs});
 assert.match(artem,/Влад и Дмитрий/);
 assert.equal(await readPhoneTrialRelationshipBlock({db:()=>assert.fail("An outsider must not read the trial"),worldId,actorId:"mayor",realMs}),"");
 assert.equal(await readPhoneTrialRelationshipBlock({db:async()=>[{trial:{...trial,active:false}}],worldId,actorId:citySofiaId,realMs}),"");
 assert.match(bot,/await trialPhoneContext,\s*"ГЛОБАЛЬНЫЕ НАСТРОЙКИ ОТНОШЕНИЙ/);
 assert.match(phone.slice(phone.indexOf("async function generateCharacterReply"),phone.indexOf("async function verifyPhoneRecall")),/extractPhoneTrialRelationshipBlock\(characterMemoryContext\)/);
 assert.match(phone.slice(phone.indexOf("async function verifyPhoneRecall")),/extractPhoneTrialRelationshipBlock\(characterMemoryContext\)/);
});
