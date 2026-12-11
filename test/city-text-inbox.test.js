import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {appendCityText,formatOwnCityTextContext,readCityText,sendCityText} from "../src/city-text-inbox.js";
import {createCityTextRuntime} from "../src/city-text-runtime.js";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {createHealthServer} from "../src/health-server.js";
import {cityMiniHtml,cityMiniScript} from "../src/city-mini-page.js";
const cityMs=Date.UTC(2026,11,11,12),worldId="own-world";
const roman={id:"10000000-0000-4000-8000-000000000001",name:"Роман",age:26};
const sofia={id:"10000000-0000-4000-8000-000000000002",name:"София",age:26,secret:"НЕ ВЫВОДИТЬ"};
const child={id:"10000000-0000-4000-8000-000000000003",name:"Ребёнок",age:15};
const foreign="10000000-0000-4000-8000-000000000004";
const nonce="10000000-0000-4000-8000-000000000005";
const roster=[roman,sofia,child];
const p={worldId,roster,cityMs};
const userPayload={message:"Привет",recipient:sofia.id,nonce};
const privateWorld=()=>appendCityText({...p,world:{},senderId:roman.id,recipientId:sofia.id,
 text:"Личное сообщение только Софии",eventKey:"npc:confirmed"});
test("City reads only participating threads, keeps the NPC thread private, and scopes trusted append",()=>{
 const world=privateWorld();
 assert.deepEqual(readCityText({...p,world}).threads,[]);
 assert.equal(readCityText({...p,world,viewerId:roman.id}).threads[0].name,"София");
 assert.equal(readCityText({...p,world,viewerId:sofia.id}).threads[0].messages[0].mine,false);
 assert.equal(appendCityText({...p,world,senderId:roman.id,recipientId:foreign,text:"Привет",eventKey:"foreign"}),world);
 assert.equal(appendCityText({...p,world,senderId:roman.id,recipientId:child.id,text:"Привет",eventKey:"minor"}),world);
 assert.equal(appendCityText({...p,world,senderId:roman.id,recipientId:sofia.id,text:"Другой текст",eventKey:"npc:confirmed"}),world);
 assert.equal(readCityText({...p,world,worldId:"foreign-world"}),null);
 assert.match(formatOwnCityTextContext({...p,world,actorId:sofia.id}),/только Софии/u);
 assert.equal(formatOwnCityTextContext({...p,world,actorId:"max"}),"");
});
test("sending stores a durable reply and retry does not repeat either turn",()=>{
 const {world}=sendCityText({...p,world:privateWorld(),payload:userPayload});
 const result=readCityText({...p,world});
 assert.equal(result.threads.length,1);
 assert.deepEqual(result.threads[0].messages.map(x=>[x.mine,x.text]),[[true,"Привет"],[false,"Привет, Макс 🙂 Как ты?"]]);
 assert.deepEqual(result.people.map(x=>x.name),["Роман","София"]);
 assert.doesNotMatch(JSON.stringify(result),/НЕ ВЫВОДИТЬ|только Софии/u);
 assert.equal(sendCityText({...p,world,payload:userPayload}).duplicate,true);
 assert.equal(sendCityText({...p,world,payload:{...userPayload,message:"Подмена"}}),null);
 assert.equal(sendCityText({...p,world,payload:{...userPayload,sender:roman.id}}),null);
});
test("signed City routes persist one Max exchange without exposing private conversations",async()=>{
 const token="test-token",id=123;
 const auth=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"test",user:JSON.stringify({id})});
 const secret=createHmac("sha256","WebAppData").update(token).digest();
 auth.set("hash",createHmac("sha256",secret).update([...auth].map(([k,v])=>k+"="+v).join("\n")).digest("hex"));
 const headers={"X-Telegram-Init-Data":auth.toString(),"Content-Type":"application/json"};
 let row={world_id:worldId,world_state:privateWorld(),updated_at:new Date(cityMs-1000).toISOString()};
 let patches=0;
 const cityText=createCityTextRuntime({now:()=>cityMs,withChatLock:async(id,fn)=>{assert.equal(id,"world-state:"+worldId);return fn();},
   isAuthorized:chatId=>chatId===id,resolveWorldId:async()=>worldId,loadRoster:async()=>roster,
   db:async(table,query,method,body)=>{
    assert.equal(table,"bot_world_states");assert.equal(query.world_id,"eq."+worldId);
    if(method==="PATCH"){assert.equal(query.updated_at,"eq."+row.updated_at);row={...row,...body};patches++;}
    return [row];
   }});
 const server=createHealthServer(()=>({ready:true}),createCityMiniHandler({botToken:token,allowedUsers:new Set([id]),cityText}));
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port;
 try{
  assert.equal((await fetch(url+"/city-text")).status,401);
  assert.equal((await fetch(url+"/city-text-send")).status,405);
  const post=payload=>fetch(url+"/city-text-send",{method:"POST",headers,body:JSON.stringify(payload)});
  assert.equal((await post({...userPayload,sender:roman.id})).status,400);
  assert.equal((await post({...userPayload,recipient:foreign})).status,409);
  assert.equal((await post(userPayload)).status,200);
  assert.equal((await post(userPayload)).status,200);
  const result=await (await fetch(url+"/city-text",{headers})).json();
  assert.equal(patches,1);
  assert.equal(result.threads[0].messages.length,2);
  assert.doesNotMatch(JSON.stringify(result),/НЕ ВЫВОДИТЬ|только Софии/u);
  assert.match(cityMiniHtml,/id="city-text-inbox"/u);assert.match(cityMiniScript,/\/city-text-send/u);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test("Sofia can mention her own fresh public stop, but not a private or stale location",()=>{
 const payload={...userPayload,message:"Ты где, София?"};
 for(const [person,expected] of [
  [{public_location_id:"cafe",public_location_at:new Date(cityMs-1000).toISOString()},/Кафе/u],
  [{public_location_id:"cafe",public_location_at:new Date(cityMs-16*60_000).toISOString()},/старой отметкой/u],
  [{public_location_id:"cafe",public_location_at:new Date(cityMs-1000).toISOString(),private_zone_id:"clubvip"},/старой отметкой/u],
 ]){
  const before={per_character:{[sofia.id]:person}};
  const {world}=sendCityText({...p,world:before,realMs:cityMs,payload});
  const response=readCityText({...p,world}).threads[0].messages.at(-1);
  assert.match(response.text,expected);
  assert.doesNotMatch(response.text,/clubvip/u);
 }
});
