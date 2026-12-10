import test from "node:test";
import assert from "node:assert/strict";
import {filterWorldCharacterMemories} from "../src/world-memory-scope.js";
import {createArchivedFactContextLoader} from "../src/archived-fact-context.js";
const fresh="11111111-1111-4111-8111-111111111111", old="22222222-2222-4222-8222-222222222222";
const orphan="33333333-3333-4333-8333-333333333333", elsewhere="44444444-4444-4444-8444-444444444444";
const chat="same-chat", world="new-world";
const titles=[{id:fresh,title:"Новая встреча",chat_id:chat,world_id:world},
  {id:old,title:"Старый сезон",chat_id:chat,world_id:"archived"}, {id:elsewhere,chat_id:"different",world_id:world}];
test("a recycled chat retains verified new memories and character traits, not archived or orphaned stories",async()=>{
  const baseline={memory:"София любит рисование."}, next={memory:`[story_id:${fresh}] София вернула зонт.`};
  const rows=await filterWorldCharacterMemories(async(table,query)=>{
    assert.equal(table,"stories");assert.equal(query.world_id,"eq."+world);assert.equal(query.chat_id,"eq."+chat);
    return titles; // even if the storage wrapper unexpectedly returns foreign metadata
  },[baseline,next,...[old,orphan,elsewhere,"invalid"].map(id=>({memory:`[story_id:${id}] историческое событие`}))],{worldId:world,chatId:chat});
  assert.deepEqual(rows,[baseline,next]);
});
test("broad recall scopes facts before ranking and reads only same-world reply evidence",async()=>{
  const facts=[old,orphan,elsewhere,fresh].map((id,i)=>({
    id:"f"+i,story_id:id,chat_id:chat,known_by:["sofia"],source_message_ids:["m"+i],
    fact:id===fresh?"Вернула зонт в кафе.":"Не должно вспоминаться",importance:5,
  }));
  const load=createArchivedFactContextLoader({
    db:async(table,params)=>{
      if(table==="story_fact_archive")return facts;
      if(table==="stories")return titles;
      if(table==="messages"){
        assert.equal(params.id,"in.(m3)");
        return [{id:"m3",story_id:fresh,role:"assistant",character_id:"sofia",content:"Вернула зонт."}];
      }
      return [];
    },formatStoryTranscript:rows=>rows.map(r=>r.content).join("\n"),
    rankRelevantArchivedFacts:(rows,_id,_query,limit)=>rows.slice(0,limit),
  });
  const result=await load(fresh,"sofia","",{
    worldId:world,chatId:chat,characterName:"София",sourceLimit:1,limit:1,includeBaselineMemories:true,
  });
  assert.match(result.context,/Новая встреча.*Вернула зонт в кафе/);
  assert.match(result.directEvidence,/Вернула зонт/);
  assert.doesNotMatch(JSON.stringify(result),/Старый сезон|Не должно вспоминаться/);
});
