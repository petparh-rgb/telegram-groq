import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import { createHealthServer } from "../src/health-server.js";
import { createCityMiniHandler } from "../src/city-mini-server.js";
import { CITY_RESIDENT_START_LOCATIONS, parseCityResidentCreate, readCityResidentCreate } from "../src/city-resident-create.js";
import { cityView } from "../src/city-navigation.js";
import { Readable } from "node:stream";

const profile = { name:"Александра",age:23,locationId:"cafecounter",startHour:9,endHour:16 };
const id = "a1920000-0000-0000-0000-000000000001";
const origin = "https://city.example.test";
const botToken = "SyntheticResidentTest";
const allowedUsers = new Set([123,456]);

function telegramHeader(userId) {
  const values = new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"resident-test",user:JSON.stringify({id:userId})});
  const data = [...values].map(([key,value])=>key+"="+value).join("\n");
  const secret = createHmac("sha256","WebAppData").update(botToken).digest();
  values.set("hash",createHmac("sha256",secret).update(data).digest("hex"));
  return {"X-Telegram-Init-Data":values.toString()};
}

test("resident input normalizes text, supports all and only explicit public locations, and reserves Max",()=>{
  const text = {...profile,name:"  Александра\u00a0  Волкова  ",profession:" Повар ",personality:" Спокойная\r\nДружелюбная ",appearance:"  Тёмные волосы "};
  assert.deepEqual(parseCityResidentCreate(text),{
    ...profile,name:"Александра Волкова",profession:"Повар",personality:"Спокойная\nДружелюбная",appearance:"Тёмные волосы",
  });
  for (const locationId of CITY_RESIDENT_START_LOCATIONS) assert.ok(parseCityResidentCreate({...profile,locationId}),locationId);
  for (const name of ["Макс","МАКС","ｍＡＸ","М.a-к.с","Mаx","Maks","Máx","μαχ","\u200cМакс","", "А".repeat(65),"<Анна>","Анна😀"]) {
    assert.equal(parseCityResidentCreate({...profile,name}),null,name);
  }
  for(const name of ["Максим","Мария","A. Smith","Сиан О’Коннор","А".repeat(64)]) assert.ok(parseCityResidentCreate({...profile,name}), name);
  for (const change of [
    {age:17},{age:121},{age:18.1},{age:"20"},{locationId:"home"},{locationId:"nightclub"},{locationId:"clubbar"},
    {startHour:-1},{endHour:24},{endHour:9},{endHour:"18"},{profession:"x".repeat(121)},{appearance:"x".repeat(1001)},
    {personality:"<div>"},{appearance:"x\u202e"},{worldId:"foreign"},{characterId:id},{ownerTelegramId:456},{profession:null},
  ]) assert.equal(parseCityResidentCreate({...profile,...change}),null,JSON.stringify(change));
  for (const age of [18,120]) assert.equal(parseCityResidentCreate({...profile,age}).age,age);
});

test("resident create body rejects overflow, invalid UTF-8 and non-JSON", async ()=>{
  const request = (chunks, headers={"content-type":"application/json"}) => Object.assign(Readable.from(chunks),{headers});
  for (const [body,headers,status] of [
    [[Buffer.from("x")],{},415],
    [[Buffer.from("x")],{"content-type":"application/json","content-length":"8193"},413],
    [[Buffer.alloc(5000),Buffer.alloc(5000)],undefined,413],
    [[Buffer.from([0xc3,0x28])],undefined,400],
  ]) assert.equal((await readCityResidentCreate(request(body,headers))).status,status);
  assert.equal((await readCityResidentCreate(request([Buffer.from(JSON.stringify(profile))]))).resident.name,profile.name);
});

test("resident creator requires authenticated Telegram or same-origin web, then returns only safe IDs and error codes",async()=>{
  let ready=true;
  const calls=[];
  const handler = createCityMiniHandler({
    botToken,allowedUsers,webAccessEnabled:true,webOrigin:origin,isReady:()=>ready,
    loadState:async()=>({view:cityView({location_id:"center"}),visitors:[]}),
    createResident:async(userId,resident)=>{
      calls.push({userId,resident});
      if(resident.name==="Дубль")return {error:"duplicate_name",private:"never returned"};
      if(resident.name==="Лимит")return {error:"roster_full"};
      if(resident.name==="Занят")return {error:"busy"};
      if(resident.name==="Чужой")return {characterId:id,name:"Different",owner:"private"};
      return {characterId:id,name:resident.name,owner:"private"};
    },
  });
  const server=createHealthServer(()=>({ready:true}),handler).listen(0,"127.0.0.1");
  await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port;
  const json={"Content-Type":"application/json"};
  const tg=telegramHeader(123);
  const post=(path,headers,body)=>fetch(base+path,{method:"POST",headers,body});
  const create=(headers,body)=>post("/city-character-create",headers,JSON.stringify(body));
  try{
    assert.equal((await fetch(base+"/city-character-create",{headers:tg})).status,405);
    assert.equal((await create(json,profile)).status,401);
    assert.equal((await create({...json,...telegramHeader(999)},profile)).status,401);
    assert.equal((await create({...tg},profile)).status,415);
    assert.equal((await post("/city-character-create",{...tg,...json},"BAD")).status,400);
    assert.equal((await post("/city-character-create",{...tg,...json},"x".repeat(8193))).status,413);
    assert.equal((await create({...tg,...json},{...profile,age:12})).status,400);
    ready=false;
    assert.equal((await create({...tg,...json},profile)).status,503);
    ready=true;
    assert.equal(calls.length,0);

    const data=await (await fetch(base+"/city-api",{headers:tg})).json();
    assert.equal(data.residentCreationAvailable,true);
    const success=await create({...tg,...json},profile);
    assert.equal(success.status,201);
    assert.deepEqual(await success.json(),{ok:true,characterId:id,name:profile.name});
    assert.deepEqual(calls[0],{userId:123,resident:{...profile,profession:"",personality:"",appearance:""}});
    for (const [name,error] of [["Дубль","duplicate_name"],["Лимит","roster_full"],["Занят","busy"]]) {
      const response=await create({...tg,...json},{...profile,name});
      assert.equal(response.status,409);
      assert.deepEqual(await response.json(),{error});
    }
    const mismatch=await create({...tg,...json},{...profile,name:"Чужой"});
    assert.equal(mismatch.status,503);
    assert.deepEqual(await mismatch.json(),{error:"unavailable"});

    const pair=await (await post("/city-web-pair-link",telegramHeader(456))).json();
    const browserHeaders={...json,Origin:origin,"Sec-Fetch-Site":"same-origin"};
    const exchange=await post("/city-web-exchange",browserHeaders,JSON.stringify({proof:new URL(pair.path,origin).hash.slice(6)}));
    assert.equal(exchange.status,200);
    const cookie=exchange.headers.get("set-cookie").split(";")[0];
    const before=calls.length;
    assert.equal((await create({...json,Cookie:cookie},profile)).status,403);
    assert.equal((await create({...browserHeaders,Cookie:cookie,Origin:"https://other.example.test"},profile)).status,403);
    assert.equal((await create({...browserHeaders,Cookie:cookie,"X-Telegram-Init-Data":"invalid"},profile)).status,401);
    assert.equal(calls.length,before);
    assert.equal((await create({...browserHeaders,Cookie:cookie},profile)).status,201);
    assert.equal(calls.at(-1).userId,456);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});

test("resident creation is unavailable without an explicitly configured callback",async()=>{
  const handler=createCityMiniHandler({botToken,allowedUsers,loadState:async()=>({view:cityView({location_id:"center"}),visitors:[]})});
  const server=createHealthServer(()=>({ready:true}),handler).listen(0,"127.0.0.1");
  await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port;
  try{
    const headers=telegramHeader(123);
    const state=await (await fetch(base+"/city-api",{headers})).json();
    assert.equal(state.residentCreationAvailable,false);
    assert.equal((await fetch(base+"/city-character-create",{method:"POST",headers})).status,404);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});

test("private cutouts are read only for an authenticated resident and advertise no asset path", async ()=>{
  const other="a1920000-0000-0000-0000-000000000002";
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgoAAAAAUAASozpAAAAABJRU5ErkJggg==","base64");
  let reply={bytes:png,contentType:"image/png"};
  let reads=0;
  const handler=createCityMiniHandler({
    botToken,allowedUsers,webAccessEnabled:true,webOrigin:origin,
    loadState:async()=>({view:cityView({location_id:"center"}),visitors:[],characters:[
      {characterId:id,name:"Анна",cutoutUrl:"https://private.example.test/image"},
      {characterId:other,name:"Мирослава",hasCutout:true},
    ]}),
    hasCharacterCutout:character=>character===id,
    loadCharacterCutout:async(user,character)=>{
      reads++;
      return user===123&&character===id?reply:null;
    },
  });
  const server=createHealthServer(()=>({ready:true}),handler).listen(0,"127.0.0.1");
  await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port;
  const direct=(headers,character=id)=>fetch(base+"/city-character-cutout",{headers:{...headers,"X-City-Character":character}});
  const telegram=telegramHeader(123);
  try{
    assert.equal((await direct({})).status,401);
    assert.equal((await direct(telegramHeader(999))).status,401);
    assert.equal((await direct(telegram,"not-a-uuid")).status,400);
    assert.equal(reads,0);
    const city=await(await fetch(base+"/city-api",{headers:telegram})).json();
    assert.equal(city.characters[0].hasCutout,true);
    assert.equal(Object.hasOwn(city.characters[1],"hasCutout"),false);
    assert.equal(Object.hasOwn(city.characters[0],"cutoutUrl"),false);
    assert.equal((await direct(telegramHeader(456))).status,404);
    assert.equal((await direct(telegram,other)).status,404);
    const response=await direct(telegram);
    assert.equal(response.status,200);
    assert.equal(response.headers.get("content-type"),"image/png");
    assert.equal(response.headers.get("cache-control"),"no-store");
    assert.equal(response.headers.get("x-content-type-options"),"nosniff");
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),png);
    reply={bytes:png,contentType:"text/html"};
    assert.equal((await direct(telegram)).status,404);
    reply={bytes:png,contentType:"image/webp"};
    assert.equal((await direct(telegram)).status,404);
    reply={bytes:Buffer.alloc(512*1024+1),contentType:"image/png"};
    assert.equal((await direct(telegram)).status,404);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
