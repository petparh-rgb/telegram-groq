import test from "node:test";
import assert from "node:assert/strict";
import {createWorldLifeSystem} from "../src/world-life.js";
import {createCityClock,skipCityClock,cityClockPending} from "../src/city-clock.js";
const H=3600000;
test("a forward skip runs before the old real-time threshold and commits its virtual checkpoint",async()=>{
  const start=Date.now()-60000,clock=skipCityClock(createCityClock(start),start+1000,6,0);
  const story={id:"story",world_id:"world",title:"Test",characters:[{id:"sofia",name:"София",age:27}]};
  let row={world_id:"world",last_simulated_at:new Date(start).toISOString(),world_state:{
    city_clock:clock,city_clock_checkpoint_ms:start,city_clock_processed_revision:0
  }};
  let calls=0;
  const events=[],errors=[];
  const system=createWorldLifeSystem({
    db:async(table,params={},method="GET",body=null)=>{
      if(table==="bot_chat_state")return [{chat_id:"123",active_story_id:null}];
      if(table==="bot_world_accounts")return [{world_id:story.world_id}];
      if(table==="stories")return [{id:"story"}];
      if(table==="bot_world_states"&&method==="GET")return [row];
      if(table==="bot_world_states"&&method==="PATCH"){row={...row,...body};return [row];}
      if(table==="bot_world_events"&&method==="POST"){events.push(...body);return body;}
      return [];
    },
    withChatLock:async(_key,fn)=>fn(),
    loadStoryForChat:async()=>story,loadWorldCharacters:async()=>story.characters,
    getRelationshipSettingsContext:async()=>"",
    groq:{chat:{completions:{create:async request=>{
      calls++;
      assert.match(JSON.stringify(request.messages),/6\.[01] часов игрового времени/);
      return {choices:[{message:{content:JSON.stringify({world_summary:"Обычный день.",
        per_character:{sofia:{current_activity:"Читает книгу"}},
        events:[{description:"София сходила в кафе.",participant_ids:["sofia"],known_by:["sofia"],hours_ago:3,importance:1}],
        relationship_changes:[],private_messages:[],incoming_call:null})}}]};
    }}}},
    logger:{log(){},warn(){},error(...args){errors.push(args)}}
  });
  await system.tick();
  assert.equal(calls,1);
  assert.deepEqual(errors,[]);
  assert.equal(cityClockPending(row.world_state),false);
  assert.equal(row.world_state.city_clock_processed_revision,1);
  assert.ok(row.world_state.city_clock_checkpoint_ms>=start+6*H);
  assert.deepEqual(row.world_state.city_clock,clock);
  assert.ok(Date.parse(row.last_simulated_at)<=Date.now());
  assert.equal(events.length,1);
  assert.ok(Date.parse(events[0].occurred_at)>=start);
  assert.ok(Date.parse(events[0].occurred_at)<=Date.now());
  await system.tick();
  assert.equal(calls,1);
});

test("the operational skip commits first even when provider backoff is active",async()=>{
 const real=Date.now()-1_000;
 const clock=skipCityClock(createCityClock(real),real,12,0);
 const start=new Date(real).toISOString();
 let row={world_id:"world",last_simulated_at:start,updated_at:start,world_state:{
  city_clock:clock,city_clock_checkpoint_ms:real,city_clock_processed_revision:0,
  simulation_retry_after:new Date(real+H).toISOString(),per_character:{
   resident:{public_location_id:"center",public_location_at:start,location:"Центр"},
  }
 }};
 const resident={id:"resident",name:"Влад",age:34};
 let calls=0,writes=0;
 const errors=[];
 const system=createWorldLifeSystem({
  db:async(table,params={},method="GET",body=null)=>{
   if(table==="bot_chat_state")return [{chat_id:"123",active_story_id:null}];
   if(table==="bot_world_accounts")return [{world_id:"world"}];
   if(table==="stories")return [{id:"story"}];
   if(table==="bot_world_states"&&method==="GET")return [row];
   if(table==="bot_world_states"&&method==="PATCH"){
    assert.equal(params.updated_at,"eq."+row.updated_at);
    row={...row,...body};writes++;return [row];
   }
   return [];
  },
  withChatLock:async(_key,fn)=>fn(),canExecutePublicMovement:async()=>true,
  loadStoryForChat:async()=>({id:"story",world_id:"world",characters:[resident]}),loadWorldCharacters:async()=>[resident],
  groq:{chat:{completions:{create:async()=>{calls++;throw Error("provider unavailable");}}}},
  logger:{log(){},warn(){},error(...args){errors.push(args)}}
 });
 await system.tick();
 assert.deepEqual(errors,[]);
 assert.equal(calls,0);
 assert.equal(writes,1);
 assert.equal(row.last_simulated_at,start);
 assert.equal(row.world_state.city_clock_processed_revision,0);
 assert.equal(row.world_state.city_clock_operational_revision,clock.revision);
 assert.equal(cityClockPending(row.world_state),false);
});

test("the web skip action needs a running world but no current or archived story",async()=>{
  // Exercise the actual handler without starting polling or a provider.
  const {readFileSync}=await import("node:fs");
  const {runInNewContext}=await import("node:vm");
  const clock=await import("../src/city-clock.js");
  const source=readFileSync(new URL("../src/bot.js",import.meta.url),"utf8");
  const handler=source.slice(source.indexOf("async function runMiniClockSkip("),source.indexOf("\nfunction isPrivateCityUser"));
  let world={city_clock:createCityClock(Date.now()-60000)},active=null,ticks=0;
  const skip=runInNewContext("("+handler+")",{
    ...clock,ALLOWED_USERS:new Set([123]),pollingReady:true,withChatLock:async(_,f)=>f(),
    memoryBackfillJobs:new Set(),wizards:new Set(),storyQueues:new Set(),
    getStoredActiveStoryId:async()=>active,cityCarOccupied:async()=>false,phone:{isCallActive:async()=>false},
    getWorldIdForChat:async()=>"fresh",readCityClockState:async()=>({world_state:world}),
    worldLife:{tick(){ticks++;},invalidateWorldContext(){}},
    db:async(table,query,method,body)=>{
      assert.equal(table,"bot_world_states");
      assert.equal(query.world_id,"eq.fresh");
      assert.equal(method,"PATCH");
      world=body.world_state;
      return [body];
    },
  });
  active="story";
  assert.equal(await skip(123,1,0),false);
  active=null;
  world.city_clock.paused=true;
  assert.equal(await skip(123,1,0),false);
  delete world.city_clock.paused;
  assert.equal(await skip(123,1,0),true);
  assert.equal(await skip(123,1,0),false);
  assert.equal(cityClockPending(world),true);
  assert.equal(ticks,1);
});
