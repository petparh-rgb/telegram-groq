import test from "node:test";
import assert from "node:assert/strict";
import {prepareStoryRecall,focusedStoryEvidence} from "../src/prior-story-recall.js";
import {createArchivedFactContextLoader} from "../src/archived-fact-context.js";
import {rankRelevantArchivedFacts} from "../src/fact-archive.js";
import {limitProviderMessages} from "../src/story-context.js";

const sofia={id:"sofia",name:"София"}, roman={id:"roman",name:"Роман"};
const characters=[sofia,roman];

test("a named recall request resolves a nickname without turning ordinary dialogue into a lookup",()=>{
  assert.deepEqual(prepareStoryRecall("София, напомни, что Рома делал с книгой.",characters,"sofia"),{
    query:"София, напомни, что Рома делал с книгой. Роман",
    focusCharacters:[roman],
  });
  assert.deepEqual(prepareStoryRecall("Рома идёт сюда.",characters,"sofia").focusCharacters,[]);
  assert.deepEqual(prepareStoryRecall("Напомни, где была София?",characters,"sofia").focusCharacters,[]);
  assert.deepEqual(prepareStoryRecall("Напомни, что делал Рома?",[...characters,{id:"another",name:"Рома"}],"sofia").focusCharacters,[]);
});

test("focused recall keeps proven references, not unrelated Sofia lessons or someone else's replies",async()=>{
  const base={chat_id:"private-chat",story_id:"old-story",known_by:["sofia"],importance:5,occurred_at:"2026-01-01"};
  const facts=[
    {...base,id:"lesson",fact_key:"sofia_reflection:lesson",fact:"София решила советоваться перед покупкой.",source_message_ids:["unrelated"]},
    {...base,id:"right",fact:"Роман возвратил Софии книгу у фонтана.",participant_ids:["roman","sofia"],source_message_ids:["sole-proof","wrong-speaker","other-world","user-raw"]},
    {...base,id:"outside",chat_id:"another-chat",fact:"Роман в другой переписке.",source_message_ids:["leak"]},
    {...base,id:"outside-world",story_id:"new-world-story",fact:"Роман и книга из другого мира.",source_message_ids:["world-leak"]},
  ];
  const seen=[];
  const loader=createArchivedFactContextLoader({rankRelevantArchivedFacts,formatStoryTranscript:rows=>rows.map(r=>r.content).join("\n"),
    db:async(table,query)=>{
      if(table==="story_fact_archive"){assert.equal(query.chat_id,"eq.private-chat");return facts;}
      if(table==="stories"){
        assert.equal(query.chat_id,"eq.private-chat");
        assert.equal(query.world_id,"eq.our-world");
        return [{id:"old-story",title:"У фонтана",chat_id:"private-chat",world_id:"our-world"},
          {id:"new-world-story",title:"Не тот мир",chat_id:"private-chat",world_id:"other-world"}];
      }
      if(table==="messages"){
        seen.push(query.id);
        return [
          {id:"sole-proof",story_id:"old-story",character_id:"sofia",role:"assistant", delivered_at:"2026-01-05T12:00:00Z",content:"Роман вернул книгу у фонтана."},
          {id:"wrong-speaker",story_id:"old-story",character_id:"roman",role:"assistant", delivered_at:"2026-01-05T12:00:00Z",content:"OTHER_SPEAKER"},
          {id:"other-world",story_id:"foreign",character_id:"sofia",role:"assistant", delivered_at:"2026-01-05T12:00:00Z",content:"CROSS_STORY"},
          {id:"user-raw",story_id:"old-story",role:"user",content:"USER_PRIVATE"},
        ];
      }
      return [];
    },
  });
  const result=await loader("current","sofia","Напомни, что делал Рома с книгой. Роман",{
    chatId:"private-chat",worldId:"our-world",characters,characterName:"София",focusCharacters:[roman],includeBaselineMemories:true,
  });
  assert.match(result.rankedEvidence,/вернул книгу у фонтана/);
  assert.match(result.context,/возвратил Софии книгу/);
  assert.doesNotMatch(JSON.stringify(result),/OTHER_SPEAKER|CROSS_STORY|USER_PRIVATE|покупкой/);
  assert.doesNotMatch(seen.join(" "),/unrelated|leak/);
  const none=await loader("current","sofia","Что было с Анной?",{
    chatId:"private-chat",characters,characterName:"София",focusCharacters:[{id:"anna",name:"Анна"}],includeBaselineMemories:true,
  });
  assert.deepEqual(none,{context:"",directEvidence:""});
});

test("compact prompt keeps the verified memory, recent dialogue and the exact latest question",()=>{
  const recall=focusedStoryEvidence({context:"Роман возвратил книгу.",rankedEvidence:"Я встретила Романа у фонтана."},"",true);
  const marker=(name,t)=>"[[KEEP:"+name+"]]"+t+"[[/KEEP]]";
  const packed=limitProviderMessages([
    {role:"system",content:["София",marker("RECENT_DIALOGUE","Последний разговор о книге. "+"длинно ".repeat(600)),
      marker("PLAYER_AGENCY","Не сочиняй за Макса."),marker("RECALL_EVIDENCE",recall),
      marker("WORLD_LIFE","Фоновая история ".repeat(300))].join("\n")},
    {role:"user",content:"Напомни, что делал Рома с книгой?"},
  ],12500,{systemBudgetChars:4500});
  assert.match(packed[0].content,/Роман возвратил книгу/);
  assert.match(packed[0].content,/Последний разговор о книге/);
  assert.match(packed[0].content,/Не сочиняй за Макса/);
  assert.equal(packed.at(-1).content,"Напомни, что делал Рома с книгой?");
});

test("named recall carries an own delivered line from an older unindexed scene into the constrained provider prompt",async()=>{
  const roman={id:"roman",name:"Роман"}, alina={id:"alina",name:"Алина"}, sofia={id:"sofia",name:"София"};
  const characters=[sofia,roman,alina];
  const story=(id,world_id="world",chat_id="chat")=>({id,title:"Сцена "+id,world_id,chat_id});
  const calls=[];
  const now="2026-01-03T07:00:00Z";
  const line=(story_id,content,extra={})=>({id:content,role:"assistant",character_id:"sofia",story_id,content,delivered_at:now,...extra});
  const db=async(table,params)=>{
    calls.push([table,params]);
    if(table==="story_fact_archive")return [];
    if(table==="stories")return [story("active"),story("foreign","elsewhere"),story("private","world","different"),
      story("without-sofia"),story("newer"),story("previous")];
    if(table==="story_characters")return [
      {story_id:"newer",character_id:"sofia"},{story_id:"previous",character_id:"sofia"},{story_id:"without-sofia",character_id:"alina"},
    ];
    if(table==="messages"){
      assert.equal(params.delivered_at,"not.is.null");
      assert.equal(params.character_id,"eq.sofia");
      if(params.story_id==="eq.newer")return [line("newer","Алина принесла чай.")];
      assert.equal(params.story_id,"eq.previous");
      return [
        line("previous","Рома, спасибо за синюю книгу у фонтана."),
        line("previous","Роман: UNDELIVERED",{delivered_at:null}),
        line("previous","Роман: RAW_USER",{role:"user"}),
        line("previous","Роман: OTHER_SPEAKER",{character_id:"alina"}),
        line("other-story","Роман: CROSSED_STORY"),
        line("previous","Алина: UNRELATED"),
      ];
    }
    assert.fail("Unexpected table "+table);
  };
  const loader=createArchivedFactContextLoader({db,rankRelevantArchivedFacts,formatStoryTranscript:rows=>rows.map(r=>r.content).join("\n")});
  async function recall(query){
    const focus=prepareStoryRecall(query,characters,sofia.id);
    return loader("active",sofia.id,focus.query,{
      chatId:"chat",worldId:"world",characters,characterName:sofia.name,includeBaselineMemories:true,focusCharacters:focus.focusCharacters,
    });
  }
  const question="Помнишь, что сделал Рома?";
  const result=await recall(question);
  assert.match(result.context,/Сцена previous/);
  const marker=(name,t)=>"[[KEEP:"+name+"]]"+t+"[[/KEEP]]";
  const packed=limitProviderMessages([
    {role:"system",content:[marker("RECENT_DIALOGUE","Новая сцена "+"длинно ".repeat(600)),
      marker("RECALL_EVIDENCE",focusedStoryEvidence(result,"",true))].join("\n")},
    {role:"user",content:question},
  ],12500,{systemBudgetChars:4500});
  assert.match(packed[0].content,/Рома, спасибо за синюю книгу у фонтана/);
  assert.doesNotMatch(JSON.stringify(result),/UNDELIVERED|RAW_USER|OTHER_SPEAKER|CROSSED_STORY|UNRELATED/);
  assert.doesNotMatch(JSON.stringify(calls.filter(([table])=>table==="messages")),/foreign|private|without-sofia|active/);
  assert.deepEqual(await recall("Напомни, что сделали Рома и Алина?"),{context:"",directEvidence:""});
});
