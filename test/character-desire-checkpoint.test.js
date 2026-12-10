import test from "node:test";
import assert from "node:assert/strict";
import { createWorldLifeSystem } from "../src/world-life.js";

async function simulate({active=false}={}){
  const story={
    id:"test-story",world_id:"test-world",title:"Test",
    characters:[{id:"sofia",name:"София",age:27},{id:"anna",name:"Анна",age:26},
      {id:"dmitry",name:"Дмитрий",age:32},{id:"ilya",name:"Илья",age:28}]
  };
  const oldTimestamp=new Date(Date.now()-3*3600000).toISOString();
  let row={world_id:story.world_id,last_simulated_at:oldTimestamp,world_state:{
    character_desire:{sofia:{value:50,manual:false},anna:{value:50,manual:true},
      dmitry:{value:50,manual:false},ilya:{value:50,manual:false},other:{value:30,manual:false}}
  }};
  let checkpoints=0,requests=0;
  const errors=[];
  const system=createWorldLifeSystem({
    db:async(table,params={},method="GET",body=null)=>{
      if(table==="bot_chat_state")return [{chat_id:"123",active_story_id:active?story.id:null}];
      if(table==="bot_world_accounts")return [{world_id:story.world_id}];
      if(table==="stories")return [{id:story.id}];
      if(table==="bot_world_states"&&method==="GET")return [row];
      if(table==="bot_world_states"&&method==="PATCH"){
        row={...row,...body};checkpoints++;return [row];
      }
      return [];
    },
    withChatLock:async(_key,fn)=>fn(),
    loadStoryForChat:async()=>story,
    loadWorldCharacters:async()=>story.characters,
    getRelationshipSettingsContext:async()=>"",
    groq:{chat:{completions:{create:async()=>{
      requests++;
      // The first request races with an edit; the next tick sees the fresh snapshot.
      if(requests===1)row={...row,world_state:{...row.world_state,character_desire:{
        ...row.world_state.character_desire,dmitry:{value:70,manual:true}
      }}};
      return {choices:[{message:{content:JSON.stringify({
        world_summary:"Обычный день.",per_character:{sofia:{current_activity:"Читает книгу"}},
        events:[],private_messages:[],relationship_changes:[],incoming_call:null,
        character_desire:{sofia:100,anna:0,dmitry:0,ilya:0,unknown:100}
      })}}]};
    }}}},
    logger:{log(){},warn(){},error(...args){errors.push(args)}}
  });
  await system.tick();
  assert.equal(requests,1);
  assert.equal(checkpoints,0,"a concurrent edit invalidates the first snapshot");
  assert.equal(row.last_simulated_at,oldTimestamp);
  assert.equal(row.world_state.character_desire.dmitry.value,70);
  await system.tick();
  assert.equal(requests,2);
  assert.deepEqual(errors,[]);
  assert.equal(checkpoints,1);
  assert.notEqual(row.last_simulated_at,oldTimestamp);
  return row.world_state.character_desire;
}

test("world checkpoint saves bounded metrics, preserves manual and concurrent edits",async()=>{
  assert.deepEqual(await simulate(),{
    sofia:{value:60,manual:false},anna:{value:50,manual:true},
    dmitry:{value:70,manual:true},ilya:{value:40,manual:false},
    other:{value:30,manual:false}
  });
});

test("world checkpoint does not advance metrics for active story participants",async()=>{
  assert.deepEqual(await simulate({active:true}),{
    sofia:{value:50,manual:false},anna:{value:50,manual:true},
    dmitry:{value:70,manual:true},ilya:{value:50,manual:false},
    other:{value:30,manual:false}
  });
});
