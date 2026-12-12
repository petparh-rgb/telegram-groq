import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {changeCityPlayerInvitation,projectCityPlayerInvitations,readActiveCityPlayerMeeting} from "../src/city-player-invitations.js";
import {getCityLocation} from "../src/city-navigation.js";

// Exercise the Telegram and Mini App handler without initializing a live bot.
// The SQL fixture covers the unit of work behind this one RPC.
const source=readFileSync(new URL("../src/bot.js",import.meta.url),"utf8");
const slice=(left,right)=>{
 const start=source.indexOf(left),end=source.indexOf(right,start);
 assert.ok(start>0&&end>start);
 return source.slice(start,end);
};
const handler=slice("function cityResidentPresence(","async function showCity(")+"\n("+
 slice("async function openCityMeeting(","\nbot.callbackQuery(")+")";
const dependencies=Object.assign({},...await Promise.all([
 "city-clock","city-navigation","city-routines","city-meetings","city-presence","city-quiet-presence",
 "city-world-location","shared-home-presence","living-world/live-executor","living-world/vacation-flow"
].map(name=>import("../src/"+name+".js"))));
const worldId="11111111-1111-4111-8111-111111111111",actor="5cd10d42-9b81-401b-91f1-ac6c96bdaf64";
const at=Date.parse("2026-12-21T18:00:00Z"),now=at-4*3600000;
const roster=[{id:actor,name:"Алина",age:27}];

function fixture({outcome="confirmed",age=60000,booked=true}={}){
 const booking=changeCityPlayerInvitation({worldId,world:{},roster,realMs:now,cityMs:now,
  action:{action:"invite",characterId:actor,locationId:"park"},preferredStartsAt:at});
 assert.equal(booking.item.status,"accepted");
 const observedAt=new Date(at-age).toISOString(),updatedAt=new Date(at-1000).toISOString();
 const world={city_player_invitations:booked?booking.ledger:undefined,
  per_character:{[actor]:{public_location_id:"park",public_location_at:observedAt}}};
 const writes=[],activeStories=new Map(),invalidated=[],stories=[],locks=[];
 let activeId=null;
 const lock=async(key,fn)=>{locks.push(key);try{return await fn();}finally{locks.pop();}};
 const open=runInNewContext(handler,{
  ...dependencies,projectCityPlayerInvitations,readActiveCityPlayerMeeting,
  getSharedWorldChatId:id=>String(id),getSharedWorldScopeOptions:()=>({}),
  Date:class extends Date{constructor(...args){super(...(args.length?args:[at]));}static now(){return at;}},
  waitForStoryQueue:async()=>{},withChatLock:lock,sharedWorldChatLock:lock,getWorldIdForChat:async()=>worldId,
  cityCar:{isOccupied:async()=>false},wizards:new Set(),phone:{isCallActive:async()=>false},isAdult:p=>p.age>=18,
  getStoredActiveStoryId:async()=>activeId,cityNavigation:{view:async()=>({location:getCityLocation("park")})},
  loadScheduledCityResidents:async()=>roster,readCityClockState:async()=>({world_state:structuredClone(world),updated_at:updatedAt}),
  newStoryAdultFields:enabled=>({adult_mode:enabled}),miniStoryAdultDefault:()=>true,
  bootstrapCreatedStoryParticipation:async()=>{},activeStories,worldLife:{invalidateWorldContext:id=>invalidated.push(id)},
  insert:async(table,fields)=>{
   assert.equal(booked,false);
   assert.equal(table,"stories");
   const row={...fields,id:"ordinary"};stories.push(row);return row;
  },
  saveStoryGenerationMode:async()=>"individual",setStoredActiveStory:async(_,id)=>{activeId=id;},
  db:async(table,q,verb,p)=>{
   if(table==="bot_city_positions")return [{location_id:"park",updated_at:updatedAt}];
   writes.push(table);
   assert.equal(verb,"POST");
   if(!booked){assert.equal(table,"story_characters");return p;}
   assert.equal(table,"rpc/city_open_player_meeting");
   assert.deepEqual(locks,[123,"city:"+worldId,"world-state:"+worldId]);
   assert.equal(p.p_world,worldId);
   assert.equal(p.p_chat,"123");
   assert.equal(p.p_invitation,booking.item.id);
   assert.equal(p.p_character,actor);
   assert.equal(p.p_room,"park");
   assert.equal(p.p_player_at,updatedAt);
   assert.equal(p.p_world_at,updatedAt);
   assert.equal(p.p_real_ms,at);
   assert.equal(p.p_city_ms,at);
   assert.match(p.p_scene,/по договорённости|согласованную встречу/);
   if(outcome==="rollback"){outcome="confirmed";return null;}
   const story={id:"11111111-2222-4333-8444-555555555555",world_id:worldId,adult_mode:p.p_adult};
   if(outcome==="mismatch")return {...story,world_id:"another"};
   activeId=story.id;
   stories.push(story);
   Object.assign(world.city_player_invitations.items[0],{status:"met",storyId:story.id});
   if(outcome==="lost")throw new Error("lost response");
   return story;
  }
 });
 return {writes,activeStories,stories,invalidated,
  close:()=>{activeId=null;activeStories.clear();},
  status:()=>projectCityPlayerInvitations(world,roster,at)[0]?.status,
  join:()=>open(123,"park",actor,null,{miniApp:true,invitationId:booking.item.id}),
  tap:()=>open(123,"park",actor)};
}

test("calendar and avatar consume the same due player meeting through one transaction",async()=>{
 for(const method of ["join","tap"]){
  const f=fixture();
  assert.equal((await f[method]()).opened,true);
  assert.equal(f.status(),"met");
  assert.deepEqual(f.invalidated,[worldId]);
  assert.equal(f.activeStories.get(123).id,f.stories[0].id);
  assert.equal(f.activeStories.get(123).adult_mode,method==="join");
  assert.equal(f.activeStories.get(123).generation_mode,"individual");
  f.close();
  assert.equal((await f.join()).opened,false);
  assert.deepEqual(f.writes,["rpc/city_open_player_meeting"]);
 }
});
test("failed checkpoint leaves a booking retryable, missing or mismatched receipts never report success",async()=>{
 for(const outcome of ["rollback","mismatch"]){
  const f=fixture({outcome});
  assert.equal((await f.join()).opened,false);
  assert.equal(f.status(),"accepted");
  assert.equal(f.stories.length,0);
  assert.equal(f.activeStories.size,0);
  assert.equal(f.invalidated.length,0);
  if(outcome==="rollback"){
   assert.equal((await f.join()).opened,true);
   assert.equal(f.status(),"met");
   assert.equal(f.stories.length,1);
  }
 }
});
test("lost response cannot create a second story, even after the first was closed",async()=>{
 const f=fixture({outcome:"lost"});
 assert.equal((await f.join()).storyId,f.stories[0].id);
 assert.equal((await f.join()).storyId,f.stories[0].id);
 assert.equal(f.writes.length,1);
 f.close();
 assert.equal((await f.join()).opened,false);
 assert.equal(f.stories.length,1);
 assert.equal(f.status(),"met");
});
test("an old map observation does not open a calendar or avatar meeting, ordinary visits still work",async()=>{
 const f=fixture({age:110*60000});
 assert.equal((await f.join()).opened,false);
 assert.equal((await f.tap()).opened,false);
 assert.equal(f.writes.length,0);
 const ordinary=fixture({booked:false});
 assert.equal((await ordinary.tap()).opened,true);
 assert.equal(ordinary.activeStories.get(123).id,"ordinary");
});
