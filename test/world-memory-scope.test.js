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
        return [{id:"m3",story_id:fresh,role:"assistant", delivered_at:"2026-01-05T12:00:00Z",character_id:"sofia",content:"Вернула зонт."}];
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

test("Sofia can recall her own words from a short closed scene before indexing",async()=>{
  const active="55555555-5555-4555-8555-555555555555";
  const load=createArchivedFactContextLoader({
    db:async(table,params)=>{
      if(table==="story_fact_archive")return [];
      if(table==="stories"){
        assert.equal(params.id,"neq."+active);
        assert.equal(params.chat_id,"eq."+chat);
        assert.equal(params.world_id,"eq."+world);
        return titles;
      }
      if(table==="story_characters"){
        assert.equal(params.story_id,"in.("+fresh+")");
        return [{story_id:fresh,character_id:"sofia"}];
      }
      if(table==="messages"){
        assert.equal(params.story_id,"eq."+fresh);
        return [
          {id:"own",story_id:fresh,role:"assistant", delivered_at:"2026-01-05T12:00:00Z",character_id:"sofia",content:"Зонт оставила в кафе."},
          {id:"player",story_id:fresh,role:"user",character_id:"sofia",content:"Личные слова Макса"},
          {id:"old",story_id:old,role:"assistant", delivered_at:"2026-01-05T12:00:00Z",character_id:"sofia",content:"Архив другой игры"},
          {id:"stranger",story_id:fresh,role:"assistant", delivered_at:"2026-01-05T12:00:00Z",character_id:"anna",content:"Чужая реплика"},
        ];
      }
      return [];
    },
    formatStoryTranscript:rows=>rows.map(r=>r.content).join("\n"),
    rankRelevantArchivedFacts:(rows,_id,_query,limit)=>rows.slice(0,limit),
  });
  const result=await load(active,"sofia","Где мы остановились?",{
    chatId:chat,worldId:world,characterName:"София",sourceLimit:3,includeBaselineMemories:true,
  });
  assert.match(result.context,/ПРЕДЫДУЩАЯ СЦЕНА/);
  assert.equal(result.directEvidence,"Зонт оставила в кафе.");
  assert.doesNotMatch(JSON.stringify(result),/Архив другой игры|Чужая реплика|Личные слова Макса/);
});

test("neither archived facts nor the unindexed fallback can cite an unsent draft",async()=>{
  for(const stamp of [null,undefined,"not a time"]){
    const load=createArchivedFactContextLoader({
      db:async(table,q)=>{
        if(table==="story_fact_archive")return [{id:"f",story_id:fresh,chat_id:chat,known_by:["sofia"],source_message_ids:["raw"],fact:"Ненаправленный черновик."}];
        if(table==="stories")return [titles[0]];
        if(table==="story_characters")return [{story_id:fresh,character_id:"sofia"}];
        if(table==="messages"){
          assert.equal(q.delivered_at,"not.is.null");
          assert.equal(q.character_id,"eq.sofia");
          assert.equal(q.role,"eq.assistant");
          return [{id:"raw",story_id:fresh,character_id:"sofia",role:"assistant",content:"Не отправлено",delivered_at:stamp}];
        }
        throw new Error(table);
      }, formatStoryTranscript:rows=>rows.map(m=>m.content).join(" "),
      rankRelevantArchivedFacts:rows=>rows
    });
    const data=await load("active","sofia","Помнишь наш разговор?",{chatId:chat,worldId:world,includeBaselineMemories:true});
    assert.deepEqual(data,{context:"",directEvidence:""});
  }
});
