import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {appendCityText,formatOwnCityTextContext,inspectCityTextTurn,readCityText,sendCityText} from "../src/city-text-inbox.js";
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
  [{public_location_id:"cafe",public_location_at:new Date(cityMs-1000).toISOString()},/в кафе/u],
  [{public_location_id:"cafe",public_location_at:new Date(cityMs-16*60_000).toISOString()},/давай чуть позже/u],
  [{public_location_id:"cafe",public_location_at:new Date(cityMs-1000).toISOString(),private_zone_id:"clubvip"},/давай чуть позже/u],
 ]){
  const before={per_character:{[sofia.id]:person}};
  const {world}=sendCityText({...p,world:before,realMs:cityMs,payload});
  const response=readCityText({...p,world}).threads[0].messages.at(-1);
  assert.match(response.text,expected);
  assert.doesNotMatch(response.text,/clubvip/u);
 }
});

test("Sofia knows she is travelling, without inventing a current location or arrival",()=>{
 const target=sofia.id;
 const before={per_character:{[target]:{living_world_trip_id:"trip-demo"}},
   living_world_execution:{journeys:{[target]:{id:"trip-demo",toId:"residential",departRealMs:cityMs-1000}}}};
 const {world}=sendCityText({...p,world:before,realMs:cityMs,payload:{...userPayload,message:"Ты где?"}});
 assert.equal(readCityText({...p,world}).threads[0].messages.at(-1).text,"Я в дороге, Макс. Ещё не добралась.");
});

test("other residents report a live ride or a public stop, never a private or stale one",()=>{
 const mayor={id:"10000000-0000-4000-8000-000000000009",name:"Андрей Ветров",age:42};
 const driver={id:"83e376f0-848e-45e5-b668-a9474ed1f79b",name:"Михаил Корнев",age:36,citySchedule:{profile_key:"sofia-personal-driver"}};
 for(const [person,expected] of [[roman,/Я пока в дороге/u],[mayor,/Я ещё в дороге/u],[driver,/Макс, я ещё в пути/u]]){
  const passengers=[...roster.filter(x=>x.id!==person.id),person];
  const trip={id:"trip-demo",toId:"residential",departRealMs:cityMs-1000};
  const get=state=>{
   const args={...p,roster:passengers,world:state,realMs:cityMs,payload:{...userPayload,recipient:person.id,message:"Ты где?"}};
   return readCityText({...args,world:sendCityText(args).world}).threads[0].messages.at(-1).text;
  };
  const underway={per_character:{[person.id]:{living_world_trip_id:trip.id}},living_world_execution:{journeys:{[person.id]:trip}}};
  assert.match(get(underway),expected);
  assert.match(get({...underway,living_world_execution:{journeys:{[person.id]:{...trip,departRealMs:cityMs-46*60_000}}}}),/не могу точно/u);
  const position={public_location_id:"bank",public_location_at:new Date(cityMs-1000).toISOString()};
  assert.equal(get({per_character:{[person.id]:position}}),"Я в банке, Макс.");
  assert.match(get({per_character:{[person.id]:{...position,private_zone_id:"hotelroom"}}}),/не могу точно/u);
 }
});

test("signed, plain text flow requests an actual action and receives a reply in the same thread",async()=>{
 const token="test-city-text-action",account=71;
 const auth=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"test",user:JSON.stringify({id:account})});
 auth.set("hash",createHmac("sha256",createHmac("sha256","WebAppData").update(token).digest())
  .update([...auth].map(([k,v])=>k+"="+v).join("\n")).digest("hex"));
 const headers={"X-Telegram-Init-Data":auth.toString(),"Content-Type":"application/json"};
 let row={world_id:worldId,world_state:privateWorld(),updated_at:new Date(cityMs-1000).toISOString()};
 const cityText=createCityTextRuntime({now:()=>cityMs,withChatLock:async(_,f)=>f(),isAuthorized:id=>id===account,
  resolveWorldId:async()=>worldId,loadRoster:async()=>roster,
  db:async(_table,query,method,body)=>{if(method==="PATCH"){assert.equal(query.updated_at,"eq."+row.updated_at);row={...row,...body};}return [row];}});
 const server=createHealthServer(()=>({ready:true}),createCityMiniHandler({botToken:token,allowedUsers:new Set([account]),cityText}));
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const root="http://127.0.0.1:"+server.address().port;
 try{
  const send=message=>fetch(root+"/city-text-send",{method:"POST",headers,body:JSON.stringify({recipient:roman.id,message,nonce})});
  const response=await send("Роман, пригласи Софию в кафе после тренировки");
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(row.world_state.city_resident_favors.items[0].guestId,sofia.id);
  assert.equal(row.world_state.city_resident_favors.items[0].afterTraining,true);
  assert.match(result.threads[0].messages.at(-1).text,/Вижу просьбу/u);
  assert.equal((await send("Роман, пригласи Софию в кафе после тренировки")).status,200);
  assert.equal(row.world_state.city_resident_favors.items.length,1);
  assert.equal(result.threads.length,1);
  assert.doesNotMatch(cityMiniHtml,/Поручения жителям|city-favors-panel/u);
  assert.doesNotMatch(cityMiniScript,/\/city-favor-action/u);
 } finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

import {projectInvitationMessages,resolveCityTextAction} from "../src/city-text-actions.js";
test("resident offers in private chat and only an answer in the matching thread changes its status",()=>{
 const offerId="10000000-0000-4000-8000-000000000022";
 const item={id:offerId,characterId:sofia.id,locationId:"cafe",direction:"to_max",status:"pending",
  createdAt:cityMs-1000,startsAt:cityMs+6*3600000,endsAt:cityMs+8*3600000};
 const seed={...privateWorld(),city_player_invitations:{version:1,items:[item]}};
 const world=projectInvitationMessages({...p,world:seed});
 const visible=readCityText({...p,world});
 assert.match(visible.threads.find(x=>x.id===sofia.id).messages[0].text,/увидимся.*Кафе/u);
 assert.equal(visible.threads.some(x=>x.id===roman.id),false);
 const run=(recipient,message)=>sendCityText({...p,world,payload:{recipient,message,nonce},
  resolveReply:payload=>resolveCityTextAction({...p,world,payload})}).world;
 assert.equal(run(roman.id,"да").city_player_invitations.items[0].status,"pending");
 assert.equal(run(sofia.id,"нет").city_player_invitations.items[0].status,"declined");
 const accepted=run(sofia.id,"Да, давай");
 assert.equal(accepted.city_player_invitations.items[0].status,"accepted");
 assert.match(readCityText({...p,world:accepted}).threads[0].messages.at(-1).text,/Договорились/u);
});

test("asking for a meeting at a given time does not silently pick a different slot",()=>{
 const world=privateWorld();
 const send=message=>sendCityText({...p,world,payload:{...userPayload,message},
  resolveReply:payload=>resolveCityTextAction({...p,world,payload})}).world;
 const proposed=send("Давай встретимся в кафе в 16:30");
 const decision=proposed.city_player_invitations?.items[0];
 assert.equal(decision?.status,"accepted");
 assert.equal(decision.startsAt,cityMs+270*60000);
 const unavailable=send("Давай встретимся в кафе в 06:30");
 assert.equal(unavailable.city_player_invitations,undefined);
 assert.match(readCityText({...p,world:unavailable}).threads[0].messages.at(-1).text,/На это время/u);
});

test("Sofia's driver's voice follows the verified roster role, not the resident name",()=>{
 const id="83e376f0-848e-45e5-b668-a9474ed1f79b";
 const plain={id,name:"Михаил",age:36};
 const args={world:{},worldId:"test-world",cityMs:1000,realMs:1000,payload:{recipient:id,nonce:"0179819b-5b1b-4509-bca6-8b4fc08f99ca",message:"Ты играешь в шахматы?"}};
 const reply=p=>sendCityText({...args,roster:[p]}).world.city_text_inbox.rows.at(-1).text;
 assert.match(reply({...plain,citySchedule:{profile_key:"sofia-personal-driver"}}),/В шахматы играю/u);
 assert.doesNotMatch(reply(plain),/В шахматы играю/u);
});

test("Kira appears in the City inbox and reports only verified work data without taking actions",async()=>{
 const {kiraId}=await import("../src/city-executive-assistant.js");
 const {projectInvitationMessages,resolveCityTextAction}=await import("../src/city-text-actions.js");
 const {readCityText,sendCityText}=await import("../src/city-text-inbox.js");
 const worldId="world-kira",cityMs=1800000000000;
 const known="00000000-0000-4000-8000-000000000001";
 const roster=[{id:kiraId,name:"Кира Левина",age:29,citySchedule:{profile_key:"max-executive-assistant"}},
   {id:known,name:"Алина",age:27}];
 const scope={worldId,roster,cityMs,realMs:cityMs,financeEnabled:true};
 const base={};
 const initial=projectInvitationMessages({...scope,world:base});
 const again=projectInvitationMessages({...scope,world:initial});
 assert.deepEqual(initial,again);
 assert.match(readCityText({...scope,world:initial}).threads[0].messages[0].text,/это Кира/);
 const main={...scope,world:initial};
 const ask=(message)=>sendCityText({...main,payload:{recipient:kiraId,nonce:"00000000-0000-4000-8000-000000000002",message},resolveReply:p=>
   resolveCityTextAction({...main,payload:p,assistantCalls:[{caller_id:known,call_type:"incoming",status:"missed"},
   {caller_id:"foreign",call_type:"incoming",status:"missed"},{caller_id:kiraId,call_type:"incoming",status:"completed"}]})});
 assert.match(ask("Кто мне звонил?").world.city_text_inbox.rows.at(-1).text,/звонки я не просматриваю/);
 assert.doesNotMatch(ask("Кто мне звонил?").world.city_text_inbox.rows.at(-1).text,/foreign|Алина|Кира/);
 assert.match(ask("Что в календаре?").world.city_text_inbox.rows.at(-1).text,/встреч или открытых приглашений/);
 const reply=ask("Какие просьбы о финансировании?");
 assert.match(reply.world.city_text_inbox.rows.at(-1).text,/Открытых просьб/);
 assert.deepEqual({...reply.world,city_text_inbox:undefined},{...initial,city_text_inbox:undefined});
 assert.equal(resolveCityTextAction({...main,roster:[{...roster[0],citySchedule:{}},roster[1]],payload:{recipient:kiraId,message:"Кто звонил?"}}),null);
});

test("evicting a turn keeps only a bounded receipt and cannot repeat an action after restart",()=>{
 const payload={...userPayload,message:"Забронируй старую встречу"};
 let world=sendCityText({...p,world:{},payload}).world;
 for(let i=0;i<14;i++){
  world=sendCityText({...p,world,cityMs:cityMs+i+1,payload:{...payload,message:"Новое сообщение "+i,
   nonce:nonce.slice(0,-4)+String(i+10).padStart(4,"0")}}).world;
 }
 world=JSON.parse(JSON.stringify(world));
 assert.equal(world.city_text_inbox.rows.length,28);
 assert.ok(!JSON.stringify(world).includes(payload.message));
 assert.equal(inspectCityTextTurn({...p,world,payload}),"superseded");
 const retry=payload=>sendCityText({...p,world,payload,resolveReply:()=>assert.fail("cannot repeat the action")});
 assert.equal(retry(payload).duplicate,true);
 assert.equal(retry({...payload,message:"Другое сообщение"}),null);
 assert.equal(inspectCityTextTurn({...p,world,payload:{...payload,recipient:roman.id}}),"new");
 assert.doesNotMatch(JSON.stringify(readCityText({...p,world,cityMs:cityMs+100})),/retired|introductions/u);
});

test("Kira's greeting never comes back after thread rotation, including an older ledger",async()=>{
 const {kiraId,kiraProfile}=await import("../src/city-executive-assistant.js");
 const scope={...p,roster:[{id:kiraId,name:"Кира",age:28,citySchedule:{profile_key:kiraProfile}}]};
 let world=projectInvitationMessages({...scope,world:{}});
 const first=world.city_text_inbox.rows[0].id;
 for(let i=1;i<=28;i++)world=appendCityText({...scope,world,senderId:kiraId,recipientId:"max",
  text:"Обновление "+i,cityMs:cityMs+i,eventKey:"notice:"+i});
 assert.equal(world.city_text_inbox.rows.some(r=>r.id===first),false);
 const legacy=structuredClone(world);
 delete legacy.city_text_inbox.introductions;
 for(const saved of [world,legacy]){
  const projected=projectInvitationMessages({...scope,world:saved,cityMs:cityMs+100});
  assert.deepEqual(projected.city_text_inbox.rows,world.city_text_inbox.rows);
  const cleared={...projected,city_text_inbox:{...projected.city_text_inbox,rows:[]}};
  assert.equal(projectInvitationMessages({...scope,world:cleared}).city_text_inbox.rows.length,0);
 }
});

test("the guest can confirm or decline their own reminder, but a stale reply cannot accept a booking",async()=>{
 const item={id:"10000000-0000-4000-8000-000000000022",characterId:sofia.id,locationId:"cafe",direction:"to_max",
  status:"pending",createdAt:cityMs-1000,startsAt:cityMs+6*3600000,endsAt:cityMs+8*3600000};
 for(const [message,answer,status] of [["Да","latest","accepted"],["Нет","latest","declined"],["Да","old","pending"],["Да","later","pending"]]){
  let row={world_id:worldId,world_state:{city_player_invitations:{version:1,items:[item]}},updated_at:new Date(cityMs-1000).toISOString()};
  const text=createCityTextRuntime({now:()=>cityMs,withChatLock:async(_,f)=>f(),isAuthorized:()=>true,
    resolveWorldId:async()=>worldId,loadRoster:async()=>roster,
    db:async(_,query,method,body)=>{if(method==="PATCH")row={...row,...body};return [structuredClone(row)];}});
  const initial=(await text(123)).threads[0].messages.at(-1);
  const reminder=(await text(123,{...userPayload,message:answer==="latest"?"Что хотела?":"Что ты хотела?",replyTo:initial.id})).threads[0].messages.at(-1);
  assert.match(reminder.text,/Зову тебя встретиться.*Кафе/);
  let replyTo=answer==="old"?initial.id:reminder.id;
  if(answer==="later"){
   const after=await text(123,{...userPayload,message:"Как прошёл день?",nonce:foreign,replyTo});
   replyTo=after.threads[0].messages.at(-1).id;
  }
  const decision={...userPayload,message,nonce:"10000000-0000-4000-8000-000000000023",replyTo};
  await text(123,decision);
  assert.equal(row.world_state.city_player_invitations.items[0].status,status);
  const before=structuredClone(row);
  await text(123,decision);
  assert.deepEqual(row,before);
 }
});
