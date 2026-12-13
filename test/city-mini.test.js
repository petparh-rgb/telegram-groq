import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import { verifyCityInitData } from "../src/city-mini-auth.js";
import { createCityMiniHandler } from "../src/city-mini-server.js";
import { createHealthServer } from "../src/health-server.js";
import { cityView, CITY_LOCATIONS } from "../src/city-navigation.js";
import { buildCityMeeting } from "../src/city-meetings.js";

const token = "test-token";
const allowed = new Set([123]);
const signed = (id=123, time=Math.floor(Date.now()/1000)) => {
  const params = new URLSearchParams({user:JSON.stringify({id}),auth_date:String(time),query_id:"test"});
  const check=[...params.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+"="+v).join("\n");
  const secret=createHmac("sha256","WebAppData").update(token).digest();
  params.set("hash",createHmac("sha256",secret).update(check).digest("hex"));
  return params.toString();
};
test("Mini App verifies signature, freshness, duplicates and allowed identity",()=>{
  const data=signed();
  assert.equal(verifyCityInitData(data,token,allowed),123);
  assert.equal(verifyCityInitData(signed(456),token,allowed),null);
  assert.equal(verifyCityInitData(signed(123,1),token,allowed),null);
  assert.equal(verifyCityInitData(data.replace("test","fake"),token,allowed),null);
  assert.equal(verifyCityInitData(data+"&auth_date=1",token,allowed),null);
  assert.equal(verifyCityInitData(data,"wrong",allowed),null);
});
test("HTTP API exposes state only to verified users; health checks remain available",async()=>{
  let reads=0;
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async id=>{
    assert.equal(id,123);reads++;
    return {view:cityView({location_id:"home"}),paused:false,visitors:[{name:"Тест",activity:"Прогулка",characterId:"hidden"}]};
  }});
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  try {
    assert.equal((await fetch(url+"/healthz")).status,200);
    assert.equal((await fetch(url+"/city-app")).status,200);
    assert.equal((await fetch(url+"/city-app.js")).status,200);
    assert.equal((await fetch(url+"/city-api")).status,401);
    assert.equal(reads,0);
    const auth={"X-Telegram-Init-Data":signed()};
    const result=await fetch(url+"/city-api",{headers:auth});
    assert.equal(result.status,200);
    assert.equal(result.headers.get("cache-control"),"no-store");
    const state=await result.json();
    assert.equal(state.currentId,"home");
    assert.equal(state.locations.length,91);
    const hotel=state.locations.find(x=>x.id==="hotel");
    const room=state.locations.find(x=>x.id==="hotelroom");
    assert.deepEqual(hotel.links,["office"]);
    assert.equal(room.entryOpen,false);
    assert.equal(room.buildingId,"hotel");
    assert.deepEqual(state.visitors,[]); // private home must not expose visitors
    assert.equal((await fetch(url+"/city-api",{method:"POST",headers:auth})).status,405);
    assert.equal(reads,1);
  } finally {server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("movement requires signed identity and valid route arguments, and returns confirmed or conflicting state",async()=>{
  let moves=0;
  let current="home";
  const state=()=>({view:cityView({location_id:current}),paused:false,visitors:[]});
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>state(),
    moveState:async(id,from,to)=>{
      assert.equal(id,123);moves++;
      if(from!==current||!cityView({location_id:current}).location.links.includes(to))return state();
      current=to;
      return {...state(),view:{...state().view,moved:true}};
    }
  });
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port+"/city-move";
  const headers={"X-Telegram-Init-Data":signed(),"X-City-From":"home","X-City-To":"residential"};
  try {
    assert.equal((await fetch(url)).status,405);
    assert.equal((await fetch(url,{method:"POST"})).status,401);
    assert.equal((await fetch(url,{method:"POST",headers:{...headers,"X-City-To":"invalid"}})).status,400);
    assert.equal(moves,0);
    const rejected=await fetch(url,{method:"POST",headers:{...headers,"X-City-To":"gym"}});
    assert.equal(rejected.status,409);
    assert.equal((await rejected.json()).currentId,"home");
    const moved=await fetch(url,{method:"POST",headers});
    assert.equal(moved.status,200);
    assert.equal((await moved.json()).currentId,"residential");
    const stale=await fetch(url,{method:"POST",headers});
    assert.equal(stale.status,409);
    assert.equal((await stale.json()).currentId,"residential");
    assert.equal(moves,3);
  } finally {server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("calendar and journal require signed identity and expose only bounded public fields",async()=>{
  let reads=0;
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>{throw new Error("unexpected state read");},
    loadCalendar:async id=>{
      assert.equal(id,123);reads++;
      return [{name:"Тест",locationName:"Парк",activity:"Прогулка",startsAt:"2026-12-05T12:00:00Z",endsAt:"2026-12-05T13:00:00Z",characterId:"hidden"}];
    },
    loadJournal:async id=>{assert.equal(id,123);reads++;return Array.from({length:20},(_,i)=>"move "+i);},
  });
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  const headers={"X-Telegram-Init-Data":signed()};
  try {
    for(const path of ["/city-calendar","/city-journal"]){
      assert.equal((await fetch(url+path)).status,401);
      assert.equal((await fetch(url+path,{method:"POST",headers})).status,405);
    }
    assert.equal(reads,0);
    const calendar=await fetch(url+"/city-calendar",{headers});
    assert.equal(calendar.status,200);
    assert.deepEqual((await calendar.json()).plans,[{name:"Тест",locationName:"Парк",activity:"Прогулка",startsAt:"2026-12-05T12:00:00Z",endsAt:"2026-12-05T13:00:00Z"}]);
    const journal=await fetch(url+"/city-journal",{headers});
    assert.equal(journal.status,200);
    assert.equal((await journal.json()).entries.length,15);
    assert.equal(reads,2);
  } finally {server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("calendar exposes time of attendance separately from the agreement but no transcript, effects or raw keys",async t=>{
  const entry={kind:"group_result",status:"presence_confirmed",locationName:"Парк",activity:"Совместная прогулка",
    name:"София",companions:["Алина"],startsAt:"2027-01-02T18:00:00Z",endsAt:"2027-01-02T20:00:00Z",
    observedAt:"2027-01-02T18:35:00.000Z"};
  const row={...entry,planId:"hidden",characterId:"hidden",description:"hidden",known_by:["hidden"],city_meeting:{private:"hidden"}};
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({}),
    loadCalendar:async()=>[row,{...row,observedAt:row.endsAt},{...row,status:"completed"},{...row,historical:true},
      {...row,kind:"holiday",historical:true},{...row,status:"presence_confirmed",observedAt:"invalid"},{...row,observedAt:undefined}]});
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  t.after(()=>{server.closeAllConnections?.();server.close();});
  const response=await fetch("http://127.0.0.1:"+server.address().port+"/city-calendar",{headers:{"X-Telegram-Init-Data":signed()}});
  const result=await response.json();
  assert.equal(response.status,200);
  assert.deepEqual(result.earlierMeetings,[entry]);
  assert.deepEqual(result.plans[1],entry);
  assert.deepEqual(result.plans.map(p=>p.status),[undefined,"presence_confirmed","unconfirmed","completed","unconfirmed","presence_confirmed"]);
  assert.equal(result.plans.filter(p=>p.observedAt).length,1);
  assert.doesNotMatch(JSON.stringify(result),/hidden|known_by|city_meeting|planId|description/);
});

test("meeting endpoint authenticates identity, checks input and reports conflicts",async()=>{
  const characterId="12345678-1234-1234-1234-123456789abc";
  let calls=0, opened=false;
  const state=()=>({view:cityView({location_id:"cafe"}),paused:opened,visitors:[{name:"Тест",activity:"Отдых",characterId,locationId:"cafe",presenceSource:"observed"}],initiative:{characterId,offerId:"123"}});
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>state(),
    meetState:async(id,location,character,offerId)=>{
      assert.equal(id,123);assert.equal(location,"cafe");assert.equal(character,characterId);calls++;
      assert.equal(offerId,calls===1?"123":null);
      if(opened)return {opened:false,message:"Busy"};
      opened=true;return {opened:true,storyId:characterId,message:"Opened"};
    }
  });
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  const headers={"X-Telegram-Init-Data":signed(),"X-City-Location":"cafe","X-City-Character":characterId};
  try{
    assert.equal((await fetch(url+"/city-meet",{headers})).status,405);
    assert.equal((await fetch(url+"/city-meet",{method:"POST"})).status,401);
    assert.equal((await fetch(url+"/city-meet",{method:"POST",headers:{...headers,"X-City-Location":"invalid-location"}})).status,400);
    assert.equal((await fetch(url+"/city-meet",{method:"POST",headers:{...headers,"X-City-Character":"bad"}})).status,400);
    assert.equal(calls,0);
    const before=await (await fetch(url+"/city-api",{headers})).json();
    assert.equal(before.visitors[0].characterId,characterId);
    assert.deepEqual(before.initiative,{characterId,offerId:"123"});
    assert.equal((await fetch(url+"/city-meet",{method:"POST",headers:{...headers,"X-City-Offer":"bad"}})).status,400);
    const success=await fetch(url+"/city-meet",{method:"POST",headers:{...headers,"X-City-Offer":"123"}});
    assert.equal(success.status,200);assert.deepEqual(await success.json(),{opened:true,storyId:characterId,message:"Opened"});
    const duplicate=await fetch(url+"/city-meet",{method:"POST",headers});
    assert.equal(duplicate.status,409);
    const after=await (await fetch(url+"/city-api",{headers})).json();
    assert.equal(after.visitors[0].characterId,undefined);
    assert.equal(after.initiative,null);
    assert.equal(calls,2);
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("city catalog only exposes public portrait paths and scoped story fields",async()=>{
  const id="12345678-1234-1234-1234-123456789abc";
  const origin="https://project.supabase.co";
  const state={view:cityView({location_id:"cafe"}),paused:false,visitors:[],characters:[
    {characterId:id,name:"Тест",locationId:"cafe",observedLocation:{locationId:"park",observedAt:new Date().toISOString(),secret:"hidden"},activity:"Отдых",portraitUrl:origin+"/storage/v1/object/public/character-portraits/a.webp",profile:{age:29,profession:"Врач",trust:0,affection:56,tension:110,secrets:"hidden"}},
    {characterId:id,name:"Тест 2",locationId:"home",activity:"",portraitUrl:origin+"/storage/v1/object/public/private-portraits/a.webp"},
    {characterId:id,name:"Тест 3",locationId:"park",activity:"",portraitUrl:"https://external.test/storage/v1/object/public/character-portraits/a.webp"},
  ]};
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,portraitOrigin:origin,loadState:async()=>state,
    loadStories:async userId=>{assert.equal(userId,123);return [{title:"Тест",active:true,createdAt:"2026-12-05",secret:"hidden"}];}
  });
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  const headers={"X-Telegram-Init-Data":signed()};
  try{
    assert.equal((await fetch(url+"/city-stories")).status,401);
    const response=await fetch(url+"/city-api",{headers});
    const imageSources=response.headers.get("content-security-policy").split(";").map(directive=>directive.trim()).find(directive=>directive.startsWith("img-src "));
    assert.ok(imageSources,"img-src directive must exist");
    assert.deepEqual(imageSources.split(/\s+/).slice(1).sort(),["'self'","data:","blob:",origin].sort());
    const result=await response.json();
    assert.equal(result.characters[0].portraitUrl,state.characters[0].portraitUrl);
    assert.equal(result.characters[0].observedLocation.locationId,"park");
    assert.equal(result.characters[0].observedLocation.secret,undefined);
    assert.equal(result.characters[1].observedLocation,null);
    assert.equal(result.characters[1].portraitUrl,null);
    assert.equal(result.characters[1].locationId,null);
    assert.equal(result.characters[2].portraitUrl,null);
    assert.deepEqual(result.characters[0].profile,{age:29,profession:"Врач",personality:null,mood:null,trust:0,affection:56,tension:null,desire:{value:null,manual:false}});
    assert.equal(result.characters[1].profile.trust,null);
    assert.deepEqual((await (await fetch(url+"/city-stories",{headers})).json()).stories,[{title:"Тест",active:true,createdAt:"2026-12-05"}]);
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("phone routes enforce Telegram identity and validate actions without exposing private context",async()=>{
  const id="12345678-1234-1234-1234-123456789abc";
  const encounterId = "a".repeat(32);
  let actions=0;
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({}),
    loadPhone:async userId=>{assert.equal(userId,123);return {contacts:[{id,name:"Тест",secret:"hidden"}],live:[{id,characterId:id,name:"Тест",status:"active",direction:"outgoing",context:"private"}],recent:[]};},
    phoneAction:async(userId,action,target)=>{assert.equal(userId,123);assert.equal(target,action==="discuss"?encounterId:id);actions++;return action==="hangup"||action==="discuss";}
  });
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  const headers={"X-Telegram-Init-Data":signed(),"X-Phone-Action":"hangup","X-Phone-Id":id};
  try{
    assert.equal((await fetch(url+"/city-phone")).status,401);
    assert.equal((await fetch(url+"/city-phone-action",{method:"POST"})).status,401);
    assert.equal((await fetch(url+"/city-phone-action",{headers})).status,405);
    assert.equal((await fetch(url+"/city-phone-action",{method:"POST",headers:{...headers,"X-Phone-Id":"bad"}})).status,400);
    assert.equal((await fetch(url+"/city-phone-action",{method:"POST",headers:{...headers,"X-Phone-Action":"unknown"}})).status,400);
    assert.equal(actions,0);
    const state=await (await fetch(url+"/city-phone",{headers})).json();
    assert.equal(state.contacts[0].secret,undefined);assert.equal(state.live[0].context,undefined);
    assert.equal((await fetch(url+"/city-phone-action",{method:"POST",headers})).status,200);
    assert.equal((await fetch(url+"/city-phone-action",{method:"POST",headers:{...headers,"X-Phone-Action":"hold"}})).status,409);
    const discuss = {...headers,"X-Phone-Action":"discuss","X-Phone-Id":encounterId};
    assert.equal((await fetch(url+"/city-phone-action",{method:"POST",headers:discuss})).status,200);
    assert.equal((await fetch(url+"/city-phone-action",{method:"POST",headers:{...discuss,"X-Phone-Id":id}})).status,400);
    assert.equal(actions,3);
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("phone dialogue requires signed identity, bounded JSON and exact call target",async()=>{
  const id="12345678-1234-1234-1234-123456789abc";let calls=0;
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({}),
    loadPhone:async()=>({contacts:[],live:[],recent:[],dialogue:{callId:id,name:"Тест",lastId:"m1",messages:[{speaker:"character",text:"Привет",privateContext:"hidden"}]}}),
    phoneMessage:async(userId,callId,message,lastId)=>{assert.equal(userId,123);assert.equal(callId,id);assert.equal(message,"Привет");calls++;return lastId==="m1";}
  });
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  const headers={"X-Telegram-Init-Data":signed(),"Content-Type":"application/json"};
  const post=(body,h=headers)=>fetch(url+"/city-phone-message",{method:"POST",headers:h,body:JSON.stringify(body)});
  try{
    assert.equal((await post({callId:id,message:"Привет",lastId:"m1"},{"Content-Type":"application/json"})).status,401);
    assert.equal((await post({callId:"bad",message:"Привет",lastId:"m1"})).status,400);
    assert.equal((await post({callId:id,message:" ".repeat(20),lastId:"m1"})).status,400);
    assert.equal((await post({callId:id,message:"a".repeat(2001),lastId:"m1"})).status,400);
    assert.equal(calls,0);
    const state=await (await fetch(url+"/city-phone",{headers})).json();
    assert.equal(state.dialogue.messages[0].text,"Привет");
    assert.equal(state.dialogue.messages[0].privateContext,undefined);
    assert.equal((await post({callId:id,message:"Привет",lastId:"m1"})).status,200);
    assert.equal((await post({callId:id,message:"Привет",lastId:"old"})).status,409);
    assert.equal(calls,2);
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("story management requires signed user, validates creation and rejects stale story IDs",async()=>{
  const id="12345678-1234-1234-1234-123456789abc";
  let calls=[],participationEnabled=false;
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({}),participationEnabled:()=>participationEnabled,storyAdultDefault:()=>true,
    loadStories:async()=>[{id,title:"Тест",active:true,secret:"hidden"}],
    storyAction:async(userId,action,payload)=>{assert.equal(userId,123);calls.push({action,payload});return {ok:action!=="finish",message:"Тест"};}
  });
  const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port,headers={"X-Telegram-Init-Data":signed(),"Content-Type":"application/json"};
  const post=(body,h=headers)=>fetch(url+"/city-story-action",{method:"POST",headers:h,body:JSON.stringify(body)});
  try{
    assert.equal((await post({action:"resume",id},{"Content-Type":"application/json"})).status,401);
    assert.equal((await post({action:"resume",id:"bad"})).status,400);
    assert.equal((await post({action:"create",title:"Тест",scene:"Кафе",characterIds:[id,id]})).status,400);
    assert.equal((await post({action:"create",title:"Тест",scene:"Кафе",characterIds:[]})).status,400);
    assert.equal(calls.length,0);
    const list=await (await fetch(url+"/city-stories",{headers})).json();
    assert.equal(list.adultDefault,true);assert.equal(list.stories[0].id,id);assert.equal(list.stories[0].secret,undefined);
    const archived=await post({action:"resume",id});
    assert.equal(archived.status,409);
    assert.deepEqual(await archived.json(),{ok:false,message:"Завершённая история доступна только для просмотра."});
    assert.equal(calls.length,0);
    assert.equal((await post({action:"finish",id})).status,409);
    assert.equal((await post({action:"create",title:"Тест",scene:"Кафе",characterIds:[id],adult_mode:true})).status,200);
    assert.deepEqual(calls[1],{action:"create",payload:{title:"Тест",scene:"Кафе",characterIds:[id]}});
    const other="22345678-1234-1234-1234-123456789abc",inviteToken="abcdef0123456789";
    assert.equal((await post({action:"invite",id,characterId:"bad"})).status,400);
    assert.equal((await post({action:"accept_invite",id,token:"bad"})).status,400);
    assert.equal(calls.length,2);
    assert.equal((await post({action:"invite",id,characterId:other})).status,200);
    assert.deepEqual(calls[2],{action:"invite",payload:{id,characterId:other}});
    assert.equal((await post({action:"accept_invite",id,token:inviteToken})).status,200);
    assert.deepEqual(calls[3],{action:"accept_invite",payload:{id,token:inviteToken}});
    assert.equal((await post({action:"decline_invite",id,token:inviteToken})).status,200);
    assert.deepEqual(calls[4],{action:"decline_invite",payload:{id,token:inviteToken}});
    const travel={action:"confirm_travel",id,from:"cafe",to:"center",lastId:"52",confirmedIds:[id,other]};
    assert.equal((await post(travel,{"Content-Type":"application/json"})).status,401);
    for(const patch of [{from:"home"},{to:"home"},{to:"clubrestroom"},{lastId:"bad cursor"},{confirmedIds:[]},{confirmedIds:[id,id]}]){
      assert.equal((await post({...travel,...patch})).status,400);
    }
    assert.equal(calls.length,5);
    assert.equal((await post(travel)).status,200);
    assert.deepEqual(calls[5],{action:"confirm_travel",payload:{id,from:"cafe",to:"center",lastId:"52",confirmedIds:[id,other]}});
    const join={action:"join_nearby",id,characterId:other,locationId:"cafe",lastId:"52"};
    assert.equal((await post(join,{"Content-Type":"application/json"})).status,401);
    for(const patch of [{locationId:"home"},{locationId:"clubrestroom"},{characterId:"bad"},{lastId:"bad cursor"}]){
      assert.equal((await post({...join,...patch})).status,400);
    }
    assert.equal(calls.length,6);
    assert.equal((await post(join)).status,200);
    assert.deepEqual(calls[6],{action:"join_nearby",payload:{id,characterId:other,locationId:"cafe",lastId:"52"}});
    const leave={action:"leave_scene",id,characterId:other,locationId:"cafe",lastId:"52",expectedIds:[id,other]};
    assert.equal((await post(leave)).status,400);
    participationEnabled=true;
    assert.equal((await post(leave,{"Content-Type":"application/json"})).status,401);
    for(const patch of [{locationId:"home"},{lastId:"0"},{lastId:"9223372036854775808"},{expectedIds:[id,id]},{expectedIds:[other]},{expectedIds:[id]}])assert.equal((await post({...leave,...patch})).status,400);
    assert.equal(calls.length,7);
    assert.equal((await post({...leave,untrusted:"ignored"})).status,200);
    assert.deepEqual(calls[7],{action:"leave_scene",payload:{id,characterId:other,locationId:"cafe",lastId:"52",expectedIds:[id,other]}});
    assert.equal((await post({...leave,action:"return_scene"})).status,400);
    assert.equal((await post({...leave,action:"return_scene",expectedIds:[id]})).status,200);
    assert.deepEqual(calls[8],{action:"return_scene",payload:{id,characterId:other,locationId:"cafe",lastId:"52",expectedIds:[id]}});


    assert.equal((await post({action:"set_adult_mode",id,adultMode:true},{"Content-Type":"application/json"})).status,401);
    assert.equal((await post({action:"set_adult_mode",id,adultMode:"true"})).status,400);
    assert.equal((await post({action:"set_adult_mode",id,adultMode:true})).status,200);
    assert.deepEqual(calls.at(-1),{action:"set_adult_mode",payload:{id,adultMode:true}});
    assert.equal((await post({action:"create",title:"Тест",scene:"Кафе",characterIds:[id],adultMode:false})).status,200);
    assert.deepEqual(calls.at(-1),{action:"create",payload:{title:"Тест",scene:"Кафе",characterIds:[id],adultMode:false}});
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("story transcript is authenticated and returns only projected dialogue",async()=>{
  const id="12345678-1234-1234-1234-123456789abc";
  let reads=0;
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({}),
    loadStoryTranscript:async(userId,storyId)=>{assert.equal(userId,123);reads++;if(storyId!==id)return null;return {id,title:"Сцена",active:true,private:"hidden",participants:[{characterId:id,name:"София",secret:"hidden"}],invitations:[{token:"abcdef0123456789",characterId:"22345678-1234-1234-1234-123456789abc",inviterName:"София",secret:"hidden"},{token:"bad",characterId:id}],messages:[{role:"user",name:"Макс",text:"Привет",private:"hidden"},{role:"system",text:"hidden"},{role:"event",name:"Событие",text:"Новый участник"},{role:"assistant",name:"София",text:"Привет"}]};}});
  const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port+"/city-story-transcript",headers={"X-Telegram-Init-Data":signed(),"X-Story-Id":id};
  try{
    assert.equal((await fetch(url)).status,401);
    assert.equal((await fetch(url,{headers:{...headers,"X-Story-Id":"bad"}})).status,400);
    assert.equal(reads,0);
    const result=await (await fetch(url,{headers})).json();
    assert.equal(result.id,id);assert.equal(result.private,undefined);assert.equal(result.participants[0].secret,undefined);assert.equal(result.participants[0].characterId,id);
    assert.deepEqual(result.invitations,[{token:"abcdef0123456789",characterId:"22345678-1234-1234-1234-123456789abc",inviterName:"София"}]);
    assert.deepEqual(result.messages,[{role:"user",name:"Макс",text:"Привет"},{role:"event",name:"Событие",text:"Новый участник"},{role:"assistant",name:"София",text:"Привет"}]);
    assert.equal((await fetch(url,{headers:{...headers,"X-Story-Id":"22345678-1234-1234-1234-123456789abc"}})).status,404);
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("story message endpoint validates identity, cursor and message",async()=>{
  const id="12345678-1234-1234-1234-123456789abc";
  let calls=0;
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({}),
    storyMessage:async(userId,storyId,lastId,message)=>{assert.equal(userId,123);assert.equal(storyId,id);assert.equal(message,"Привет");calls++;return {ok:lastId===null,message:"Проверено"};}});
  const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port+"/city-story-message",headers={"X-Telegram-Init-Data":signed(),"Content-Type":"application/json"};
  const post=(body,h=headers)=>fetch(url,{method:"POST",headers:h,body:JSON.stringify(body)});
  try{
    assert.equal((await post({id,lastId:null,message:"Привет"},{"Content-Type":"application/json"})).status,401);
    assert.equal((await post({id,message:"Привет"})).status,400);
    assert.equal((await post({id,lastId:"bad cursor",message:"Привет"})).status,400);
    assert.equal((await post({id,lastId:null,message:"x".repeat(2001)})).status,400);
    assert.equal(calls,0);
    assert.equal((await post({id,lastId:null,message:" Привет "})).status,200);
    assert.equal((await post({id,lastId:"stale",message:"Привет"})).status,409);
    assert.equal(calls,2);
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("desire endpoint requires verified user and valid individual metric",async()=>{
 const id="12345678-1234-1234-1234-123456789abc";
 const body={id,mode:"manual",value:100,expectedValue:null,expectedManual:false};
 let calls=0;
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,desireAction:async(user,edit)=>{
   assert.equal(user,123);assert.equal(edit.id,id);calls++;return {value:edit.value,manual:true};
 }});
 const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port+"/city-desire";
 const send=(payload,auth=true)=>fetch(url,{method:"POST",headers:{"Content-Type":"application/json",...(auth?{"X-Telegram-Init-Data":signed()}:{})},body:JSON.stringify(payload)});
 try{
   assert.equal((await send(body,false)).status,401);
   for(const bad of [{...body,value:101},{...body,id:"unknown"},{...body,expectedManual:null}])assert.equal((await send(bad)).status,400);
   const response=await send(body);assert.equal(response.status,200);assert.deepEqual((await response.json()).desire,{value:100,manual:true});assert.equal(calls,1);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("clock skips require signed identity, allowed duration and current revision",async()=>{
  let revision=0,calls=0,rate=4;
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,
    loadState:async()=>({view:cityView({location_id:"home"}),paused:false,visitors:[],cityTime:{rate,revision,pending:false},lastSimulatedAt:"2026-12-05T13:00:00+01:00"}),
    clockAction:async(user,hours,expected)=>{
      assert.equal(user,123);assert.equal(hours,6);calls++;
      if(expected!==revision)return false;
      revision++;return true;
    }
  });
  const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  const auth={"X-Telegram-Init-Data":signed()};
  const headers={...auth,"X-City-Skip-Hours":"6","X-City-Clock-Revision":"0"};
  const post=h=>fetch(url+"/city-clock-skip",{method:"POST",headers:h});
  try{
    assert.equal((await fetch(url+"/city-clock-skip",{headers:auth})).status,405);
    assert.equal((await post({})).status,401);
    assert.equal((await post({...headers,"X-City-Skip-Hours":"-6"})).status,400);
    assert.equal((await post({...headers,"X-City-Clock-Revision":"x"})).status,400);
    assert.equal(calls,0);
    assert.equal((await post(headers)).status,200);
    assert.equal((await post(headers)).status,409);
    assert.equal(revision,1);
    const state=await (await fetch(url+"/city-api",{headers:auth})).json();
    assert.deepEqual(state.cityTime,{rate:4,revision:1,pending:false});
    assert.equal(state.lastSimulatedAt,"2026-12-05T12:00:00.000Z");
    rate=12;
    const faster=await (await fetch(url+"/city-api",{headers:auth})).json();
    assert.deepEqual(faster.cityTime,{rate:12,revision:1,pending:false});
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("car endpoints authenticate callers and validate revision and destination", async () => {
  const calls = [];
  const handler = createCityMiniHandler({
    botToken: token, allowedUsers: allowed,
    carAction: async (...args) => {
      calls.push(args);
      return { ok: true, car: { status: args[1] ? "driving" : "parked" } };
    },
  });
  const server = createHealthServer(() => ({ ready: true }), handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  const auth = { "X-Telegram-Init-Data": signed() };
  const headers = { ...auth, "X-City-Car-Action": "drive", "X-City-Car-Revision": "1", "X-City-Car-Destination": "gym" };
  try {
    assert.equal((await fetch(url + "/city-car")).status, 401);
    assert.equal((await fetch(url + "/city-car-action", { headers })).status, 405);
    assert.equal((await fetch(url + "/city-car-action", { method: "POST", headers: {
      ...headers, "X-City-Car-Destination": "fake-location",
    } })).status, 400);
    assert.equal((await fetch(url + "/city-car-action", { method: "POST", headers: {
      ...headers, "X-City-Car-Revision": "-1",
    } })).status, 400);
    assert.equal(calls.length, 0);
    const parked = await fetch(url + "/city-car", { headers: auth });
    assert.equal((await parked.json()).car.status, "parked");
    const trip = await fetch(url + "/city-car-action", { method: "POST", headers });
    assert.equal((await trip.json()).car.status, "driving");
    assert.deepEqual(calls.at(-1), [123, "drive", 1, "gym"]);
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }
});

test("the shared home displays Sofia's morning presence without exposing it in other areas", async () => {
  let locationId = "home";
  const handler = createCityMiniHandler({
    botToken: token, allowedUsers: allowed,
    loadState: async () => ({
      view: cityView({ location_id: locationId }),
      paused: false, visitors: [],
      characters: [{
        characterId: "305f4980-a722-49e3-8db9-54de8ffba600", name: "София",
        locationId: "home", sharedHomePresence: "scheduled",
      }],
    }),
  });
  const server = createHealthServer(() => ({ ready: true }), handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/city-api";
  const read = async () => (await fetch(url, { headers: { "X-Telegram-Init-Data": signed() } })).json();
  try {
    const home = await read();
    assert.equal(home.characters[0].sharedHomePresence, "scheduled");
    assert.equal(home.sharedHomePresent, false);
    assert.deepEqual(home.visitors, []);
    for (locationId of ["homebathroom", "residential"]) {
      const state = await read();
      assert.equal(state.currentId, locationId);
      assert.equal(state.characters[0].sharedHomePresence, locationId === "homebathroom" ? "scheduled" : null);
      assert.equal(state.characters[0].locationId, null);
    }
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }
});

test("home dialogue endpoint delegates to confirmed Sofia meeting and rejects unrelated private locations",async()=>{
 const characterId="12345678-1234-1234-1234-123456789abc";
 const character={id:characterId,name:"София",age:27};
 let confirmed=false,calls=0;
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({view:cityView({location_id:"home"}),paused:false,visitors:[]}),
 meetState:async(userId,location,id,offerId)=>{
  calls++;assert.equal(userId,123);
  const meeting=buildCityMeeting({character:id===characterId?character:null,locationId:"home",expectedLocationId:location,confirmedSharedHome:confirmed,initiatedByCharacter:offerId!==null});
  return meeting?{opened:true,storyId:characterId,message:"Opened"}:{opened:false,message:"Not confirmed"};
 }});
 const server=createHealthServer(()=>({ready:true}),handler);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port+"/city-meet";
 const headers={"X-Telegram-Init-Data":signed(),"X-City-Location":"home","X-City-Character":characterId};
 try{
  assert.equal((await fetch(url,{method:"POST",headers})).status,409);
  confirmed=true;
  assert.equal((await fetch(url,{method:"POST",headers})).status,200);
  assert.equal((await fetch(url,{method:"POST",headers:{...headers,"X-City-Offer":"123"}})).status,409);
  const otherRooms=CITY_LOCATIONS.filter(x=>x.private&&x.id!=="home");
  for(const loc of otherRooms){
   assert.equal((await fetch(url,{method:"POST",headers:{...headers,"X-City-Location":loc.id}})).status,409);
  }
  assert.equal(calls,3+otherRooms.length);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("private-room visitors are limited to confirmed residents in the player's actual room",async()=>{
 const id="12345678-1234-1234-1234-123456789abc";
 const other="22345678-1234-1234-1234-123456789abc";
 let paused=false,location="homeliving";
 const visitors=[{name:"Анна",characterId:id,locationId:"homeliving",activity:"Находится здесь",presenceSource:"local_confirmed"},{name:"Виктория",characterId:other,locationId:"homekitchen",presenceSource:"local_confirmed"},{name:"Прогноз",characterId:other,locationId:"homeliving",presenceSource:"schedule"}];
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({view:cityView({location_id:location}),paused,visitors,characters:[{name:"Анна",characterId:id,locationId:"homeliving"}]}),meetState:async()=>({opened:false})});
 const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port+"/city-api",headers={"X-Telegram-Init-Data":signed()};
 try{
  const read=async()=>await (await fetch(url,{headers})).json();
  const state=await read();
  assert.deepEqual(state.visitors,[{name:"Анна",activity:"Находится здесь",characterId:id,present:true}]);
  assert.equal(state.characters[0].locationId,null);
  paused=true;assert.deepEqual((await read()).visitors,[]);
  paused=false;location="home";assert.deepEqual((await read()).visitors,[]);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("nearby join projection never includes other rooms or unregistered candidates",async()=>{
 const id="12345678-1234-1234-1234-123456789abc",other="22345678-1234-1234-1234-123456789abc",third="32345678-1234-1234-1234-123456789abc";
 let location="cafe",callActive=false;
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({view:cityView({location_id:location}),paused:true,storyActive:true,callActive,visitors:[],characters:[{characterId:id,name:"Анна"},{characterId:other,name:"Марк"}],sceneJoinStoryId:third,sceneJoinCandidates:[{characterId:id,locationId:"cafe"},{characterId:other,locationId:"park"},{characterId:third,locationId:"cafe"}]})});
 const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
 const read=async()=>await (await fetch("http://127.0.0.1:"+server.address().port+"/city-api",{headers:{"X-Telegram-Init-Data":signed()}})).json();
 try{
  assert.deepEqual((await read()).sceneJoinCandidates,[id]);
  callActive=true;assert.equal((await read()).sceneJoinCandidates,undefined);
  callActive=false;location="home";assert.equal((await read()).sceneJoinCandidates,undefined);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("departure offer is projected only for the current ordinary public scene location",async()=>{
 const id="12345678-1234-1234-1234-123456789abc",storyId="22345678-1234-1234-1234-123456789abc";
 let location="cafe",callActive=false,reason="rest",offerLocation="cafe";
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({view:cityView({location_id:location}),paused:true,storyActive:true,callActive,visitors:[],characters:[{characterId:id,name:"Анна"}],sceneDepartureOffer:{characterId:id,storyId,locationId:offerLocation,reason,offerId:"123",privateData:"not exposed"}})});
 const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
 const read=async()=>await (await fetch("http://127.0.0.1:"+server.address().port+"/city-api",{headers:{"X-Telegram-Init-Data":signed()}})).json();
 try{
  assert.deepEqual((await read()).sceneDepartureOffer,{characterId:id,storyId,reason:"rest",offerId:"123"});
  callActive=true;assert.equal((await read()).sceneDepartureOffer,undefined);
  callActive=false;offerLocation="park";assert.equal((await read()).sceneDepartureOffer,undefined);
  offerLocation="cafe";reason="untrusted";assert.equal((await read()).sceneDepartureOffer,undefined);
  reason="rest";location="home";offerLocation="home";assert.equal((await read()).sceneDepartureOffer,undefined);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("joining a live encounter requires Telegram identity and passes only the encounter ID", async () => {
  const encounterId = "a".repeat(32);
  let actions = 0;
  const handler = createCityMiniHandler({
    botToken: token, allowedUsers: allowed, loadState: async () => ({}),
    storyAction: async (id, action, payload) => {
      assert.equal(id, 123);
      assert.equal(action, "join_encounter");
      assert.deepEqual(payload, { encounterId });
      actions++;
      return { ok: false, message: "Встреча уже закончилась." };
    },
  });
  const server = createHealthServer(() => ({ ready: true }), handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/city-story-action";
  const request = (id, authenticated = true) => fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(authenticated ? { "X-Telegram-Init-Data": signed() } : {}) },
    body: JSON.stringify({ action: "join_encounter", encounterId: id, characterIds: ["client-injected"] }),
  });
  try {
    assert.equal((await request(encounterId, false)).status, 401);
    assert.equal((await request("bad")).status, 400);
    assert.equal((await request(encounterId)).status, 409);
    assert.equal(actions, 1);
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }
});

test("signed commerce endpoints reject foreign users and untrusted payload fields",async()=>{
  let calls=0;
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,commercePhone:async(id,action)=>{
    assert.equal(id,123);calls++;
    return action ? {ok:true,revision:1} : {ok:true,state:{currency:"city_credits",revision:0}};
  }});
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  const headers={"X-Telegram-Init-Data":signed(),"Content-Type":"application/json"};
  const post=body=>fetch(url+"/city-commerce-action",{method:"POST",headers,body:JSON.stringify(body)});
  try{
    assert.equal((await fetch(url+"/city-commerce")).status,401);
    assert.equal((await fetch(url+"/city-commerce",{headers:{"X-Telegram-Init-Data":signed(456)}})).status,401);
    assert.equal((await post({action:"transfer",revision:0,payload:{recipientId:"s",amount:2,actorId:"s"}})).status,400);
    assert.equal((await (await fetch(url+"/city-commerce",{headers})).json()).state.currency,"city_credits");
    assert.deepEqual(await (await post({action:"transfer",revision:0,payload:{recipientId:"s",amount:2}})).json(),{ok:true,revision:1});
    assert.equal(calls,2);
  }finally{server.closeAllConnections();server.close();}
});

test("versioned venue art serves only bundled WebP backgrounds without loading a world",async()=>{
  const {cityVenueArt}=await import("../src/city-venue-art.js");
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,isReady:()=>false});
  const server=createHealthServer(()=>({ready:false}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  try {
    assert.deepEqual(Object.keys(cityVenueArt),["gym","gymshower","homebathroom","cityhall","bank","stripclub","stripclubvip","stripclubprivate","stripclubrestroom"]);
    for(const {src} of Object.values(cityVenueArt)){
      const res=await fetch(url+src);
      assert.equal(res.status,200);
      assert.equal(res.headers.get("content-type"),"image/webp");
      assert.match(res.headers.get("cache-control"),/public.*immutable/);
      const bytes=Buffer.from(await res.arrayBuffer());
      assert.equal(bytes.toString("ascii",8,12),"WEBP");
      assert.ok(bytes.length>10000&&bytes.length<100000);
      const head=await fetch(url+src,{method:"HEAD"});
      assert.equal(head.status,200);
      assert.equal(head.headers.get("content-length"),String(bytes.length));
      assert.equal((await head.arrayBuffer()).byteLength,0);
    }
    assert.equal((await fetch(url+"/city-venue-art/bank.webp")).status,404);
    assert.equal((await fetch(url+cityVenueArt.bank.src,{method:"POST"})).status,405);
    assert.equal((await fetch(url+"/city-api")).status,401);
  } finally {server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("club preview and entry route use the same city clock; exit remains available after closing",async()=>{
  let location="center";
  let cityNow=new Date("2026-12-09T21:59:00Z");
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({
    view:cityView({location_id:location},cityNow),paused:false,visitors:[],cityNow,
  })});
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port+"/city-api";
  const get=async()=>{
    const result=await fetch(url,{headers:{"X-Telegram-Init-Data":signed()}});
    assert.equal(result.status,200);
    return (await result.json()).locations;
  };
  try{
    for(const [clock,open] of [["21:59",false],["22:00",true],["05:59",true],["06:00",false]]){
      cityNow=new Date("2026-12-09T"+clock+":00Z");
      const places=await get();
      assert.equal(places.find(l=>l.id==="stripclub").entryOpen,open);
      assert.equal(places.find(l=>l.id==="center").links.includes("stripclub"),open);
      assert.equal(places.find(l=>l.id==="cityhall").entryOpen,undefined);
    }
    location="stripclub";
    const club=(await get()).find(l=>l.id==="stripclub");
    assert.equal(club.entryOpen,false);
    assert.deepEqual(club.links,["center"]);
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("location layer receives a confirmed-arrival marker only for a visitor observed here",async()=>{
 const resident="12345678-1234-1234-1234-123456789abc";
 const scheduled="22345678-1234-1234-1234-123456789abc";
 const elsewhere="32345678-1234-1234-1234-123456789abc";
 let paused=false;
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,meetState:async()=>({opened:false}),loadState:async()=>({
  view:cityView({location_id:"cafe"}),paused,visitors:[
   {characterId:resident,locationId:"cafe",presenceSource:"observed",name:"София",activity:"На месте"},
   {characterId:scheduled,locationId:"cafe",presenceSource:"schedule",name:"Анна",activity:"Планы"},
   {characterId:elsewhere,locationId:"restaurant",presenceSource:"observed",name:"Марк",activity:"На месте"},
  ],
 })});
 const server=createHealthServer(()=>({ready:true}),handler);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port+"/city-api";
 const read=async()=>await (await fetch(url,{headers:{"X-Telegram-Init-Data":signed()}})).json();
 try{
  const open=await read();
  assert.deepEqual(open.visitors.filter(v=>v.present).map(v=>v.characterId),[resident]);
  paused=true;
  const closed=await read();
  assert.ok(closed.visitors.every(v=>v.characterId===undefined&&v.present===undefined));
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("player invitations accept only world-authenticated requests and scoped payloads",async()=>{
 const id="12345678-1234-1234-1234-123456789abc";
 const calls=[];
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,playerInvitationAction:async(userId,action)=>{
  calls.push({userId,action});
  return {ok:false,message:"Приглашение уже закрыто.",privateField:"hidden"};
 }});
 const server=createHealthServer(()=>({ready:true}),handler);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port+"/city-player-invitation";
 const headers={"X-Telegram-Init-Data":signed(),"Content-Type":"application/json"};
 const post=(body,withHeaders=headers)=>fetch(url,{method:"POST",headers:withHeaders,body:JSON.stringify(body)});
 try{
  assert.equal((await fetch(url)).status,405);
  assert.equal((await post({action:"accept",id},{"Content-Type":"application/json"})).status,401);
  assert.equal((await post({action:"accept",id},{...headers,"X-Telegram-Init-Data":signed(555)})).status,401);
  assert.equal((await post({action:"accept",id,status:"met"})).status,400);
  assert.equal((await post({action:"invite",characterId:id,locationId:"home"})).status,400);
  const result=await post({action:"accept",id});
  assert.equal(result.status,409);
  assert.deepEqual(await result.json(),{ok:false,message:"Приглашение уже закрыто."});
  assert.deepEqual(calls,[{userId:123,action:{action:"accept",id}}]);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("City social reads and reactions require the private signed identity and explicit edition",async()=>{
 const calls=[],id="0123456789abcdef0123456789abcdef";
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,citySocial:async(user,mature,action)=>{
  calls.push({user,mature,action});
  return action?{liked:action.liked}:{posts:[],authors:[],mature};
 }});
 const server=createHealthServer(()=>({ready:true}),handler);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const root="http://127.0.0.1:"+server.address().port;
 const h={"X-Telegram-Init-Data":signed(),"X-City-Social-Mode":"public","Content-Type":"application/json"};
 const post=(body,headers=h)=>fetch(root+"/city-social-like",{method:"POST",headers,body:JSON.stringify(body)});
 try{
  assert.equal((await fetch(root+"/city-social",{headers:{"X-City-Social-Mode":"mature"}})).status,401);
  assert.equal((await fetch(root+"/city-social",{headers:{"X-Telegram-Init-Data":signed()}})).status,400);
  assert.equal((await post({id,liked:true,worldId:"another"})).status,400);
  assert.equal((await post({id,liked:true},{...h,"X-Telegram-Init-Data":signed(555)})).status,401);
  assert.deepEqual(await (await fetch(root+"/city-social",{headers:h})).json(),{ok:true,feed:{posts:[],authors:[],mature:false}});
  assert.equal((await fetch(root+"/city-social",{headers:{...h,"X-City-Social-Mode":"mature"}})).status,200);
  assert.deepEqual(await (await post({id,liked:true})).json(),{ok:true,liked:true});
  assert.deepEqual(calls,[
   {user:123,mature:false,action:null},{user:123,mature:true,action:null},{user:123,mature:false,action:{id,liked:true}},
  ]);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});


test("scene images require identity plus the proper feed edition before any read",async()=>{
 const reads=[];
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,citySocialArt:async(...args)=>{
  reads.push(args);
  return {bytes:Buffer.from("protected fixture"),contentType:"image/webp"};
 }});
 const server=createHealthServer(()=>({ready:true}),handler);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const root="http://127.0.0.1:"+server.address().port+"/city-social-art";
 const h={"X-City-Social-Mode":"mature","X-City-Social-Scene":"night-window"};
 try{
  assert.equal((await fetch(root,{headers:h})).status,401);
  const signedHeaders={...h,"X-Telegram-Init-Data":signed()};
  assert.equal((await fetch(root,{headers:{...signedHeaders,"X-City-Social-Mode":"public"}})).status,404);
  const ok=await fetch(root,{headers:signedHeaders});
  assert.equal(ok.status,200);assert.equal(ok.headers.get("cache-control"),"no-store");
  assert.deepEqual(reads,[[123,"night-window",true]]);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("signed City comment endpoint scopes both feeds, sanitizes and retries once by client nonce",async()=>{
 const {readCitySocial,submitCitySocialComment,changeCitySocialLike}=await import("../src/city-social.js");
 const cityMs=Date.UTC(2026,11,10,23),roster=[{id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:28}];
 let world={},writes=0;
 const params=(mature,news)=>({world,worldId:"test-city",roster,realMs:cityMs,cityMs,mature,news});
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,citySocial:async(user,mature,action,news)=>{
  if(!action)return readCitySocial(params(mature,news));
  const comment=typeof action.text==="string",p=params(mature,news);
  const c=comment?submitCitySocialComment(p,action):changeCitySocialLike(p,action);
  if(c?.changed){writes++;world={...world,[comment?"city_social_comments":"city_social_likes"]:c.value};}
  return c;
 }});
 const server=createHealthServer(()=>({ready:true}),handler);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const root="http://127.0.0.1:"+server.address().port;
 const h=mode=>({"X-Telegram-Init-Data":signed(),"X-City-Social-Mode":mode,"Content-Type":"application/json"});
 const send=(mode,data,headers=h(mode),path="comment")=>fetch(root+"/city-social-"+path,{method:"POST",headers,body:JSON.stringify(data)});
 const feed=async mode=>(await (await fetch(root+"/city-social",{headers:h(mode)})).json()).feed;
 try{
  const [news]=(await feed("news")).posts;
  const [publicPost]=(await feed("public")).posts;
  const nonce="00000000-0000-4000-8000-000000000001";
  const comment={id:news.id,text:"  Отличное место!  ",nonce};
  assert.equal((await send("news",comment,{"X-City-Social-Mode":"news","Content-Type":"application/json"})).status,401);
  assert.equal((await send("news",{...comment,text:"x".repeat(401)})).status,400);
  assert.equal((await send("mature",comment)).status,409);
  assert.equal((await send("news",{...comment,id:publicPost.id})).status,409);
  assert.equal((await send("news",{...comment,author:"София"})).status,400);
  const first=await (await send("news",comment)).json();
  assert.equal(first.comment.text,"Отличное место!");
  assert.equal(first.comment.author,"Макс");
  assert.deepEqual(await (await send("news",comment)).json(),first);
  assert.equal((await send("news",{...comment,text:"Изменено"})).status,409);
  assert.equal(writes,1);
  assert.deepEqual((await feed("news")).posts[0].comments,[first.comment]);
  assert.equal((await feed("public")).posts[0].comments,undefined);
  assert.equal((await send("news",{id:news.id,liked:true},h("news"),"like")).status,200);
  assert.equal((await feed("news")).posts[0].liked,true);
  assert.equal((await send("news",{id:news.id,liked:false},h("news"),"like")).status,200);
  assert.equal((await feed("news")).posts[0].liked,false);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("the current public venue panel is authenticated and strips internal incident evidence",async()=>{
  let locationId="cafepatio";
  const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,loadState:async()=>({
    view:cityView({location_id:locationId}),paused:false,visitors:[],
    venueCondition:{title:"Терраса закрыта",text:"Из-за ветра гостей принимают в зале.",witnessIds:["hidden"],rawState:"hidden"}
  })});
  const server=createHealthServer(()=>({ready:true}),handler);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port+"/city-api";
  const headers={"X-Telegram-Init-Data":signed()};
  try{
    assert.equal((await fetch(url)).status,401);
    const open=await (await fetch(url,{headers})).json();
    assert.deepEqual(open.venueCondition,{title:"Терраса закрыта",text:"Из-за ветра гостей принимают в зале."});
    locationId="homekitchen";
    const closed=await (await fetch(url,{headers})).json();
    assert.equal(closed.venueCondition,undefined);
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("signed map and calendar expose the public holiday program without asserting attendance",async()=>{
 const {cityHolidayCalendar}=await import("../src/city-holiday-season.js");
 let date=new Date("2027-01-10T18:00:00Z");
 const handler=createCityMiniHandler({botToken:token,allowedUsers:allowed,
  loadState:async()=>({view:cityView({location_id:"centersquare"},date),cityNow:date,paused:true,visitors:[]}),
  loadCalendar:async()=>cityHolidayCalendar(date)});
 const server=createHealthServer(()=>({ready:true}),handler).listen(0,"127.0.0.1");
 await once(server,"listening");
 const root="http://127.0.0.1:"+server.address().port;
 const headers={"X-Telegram-Init-Data":signed()};
 const get=async path=>{const r=await fetch(root+path,{headers});assert.equal(r.status,200);return r.json();};
 try{
  const state=await get("/city-api");
  assert.match(state.holiday.text,/Закрытие праздничного сезона/u);
  assert.match(state.locations.find(l=>l.id==="centersquare").description,/Закрытие праздничного сезона/u);
  assert.equal(state.paused,true);
  assert.deepEqual(state.visitors,[]);
  const calendar=await get("/city-calendar");
  assert.ok(calendar.plans.some(p=>p.kind==="holiday"&&p.activity==="Закрытие праздничного сезона"));
  date=new Date("2027-01-11T00:00:00Z");
  assert.equal((await get("/city-api")).holiday,undefined);
  assert.deepEqual((await get("/city-calendar")).plans,[]);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
