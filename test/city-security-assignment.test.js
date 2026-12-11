import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {createCityTextRuntime} from "../src/city-text-runtime.js";
import {createHealthServer} from "../src/health-server.js";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {applyCommercePhoneAction} from "../src/living-world/commerce-phone.js";
import {advanceSecurityAssignment,SECURITY_FIELD} from "../src/living-world/security-assignment.js";
import {readCityText} from "../src/city-text-inbox.js";

const worldId="security-fixture", now=Date.UTC(2026,11,11,9), H=3600000;
const guard={id:"80000000-0000-4000-8000-000000000001",name:"Игорь Белов",age:"42",citySchedule:{profile_key:"max-personal-security"}};
const sofia={id:citySofiaId,name:"София",age:"33"};
const other={id:"80000000-0000-4000-8000-000000000002",name:"Михаил",age:"36"};
const roster=[guard,sofia,other];
const quote="Нужно проследить за Софией";
const payload=(message,i,recipient=guard.id)=>({nonce:"80000000-0000-4000-8000-"+String(i).padStart(12,"0"),message,recipient});
function fixture(funded=true){
 let ms=now;
 let row={world_id:worldId,updated_at:new Date(now-1).toISOString(),world_state:funded
  ?applyCommercePhoneAction({world:{},worldId,characters:roster,cityMs:now-2,realMs:now-2,request:{action:"imba",revision:0,payload:{}}}).world:{}};
 let writes=0;
 const run=createCityTextRuntime({now:()=>ms,resolveWorldId:async()=>worldId,withChatLock:async(_,f)=>f(),loadRoster:async()=>roster,
  isAuthorized:id=>id===123,financeEnabled:()=>true,loadActionContext:async()=>({canAct:true}),
  db:async(_,q,method,body)=>{
   assert.equal(q.world_id,"eq."+worldId);
   if(method==="PATCH"){assert.equal(q.updated_at,"eq."+row.updated_at);row={...row,...body};writes++;}
   return [row];
  }});
 return {run,tick:t=>ms=t,get row(){return row;},setWorld:w=>row={...row,world_state:w},get writes(){return writes}};
}
const recent=out=>out.threads.find(t=>t.id===guard.id)?.messages.at(-1)?.text;
test("signed phone thread quotes, charges once, returns a receipt, and shares just scoped evidence after deadline",async()=>{
 const f=fixture(),token="fixture-city-bot";
 const auth=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"test",user:JSON.stringify({id:123})});
 const secret=createHmac("sha256","WebAppData").update(token).digest();
 auth.set("hash",createHmac("sha256",secret).update([...auth].map(([k,v])=>k+"="+v).join("\n")).digest("hex"));
 const headers={"X-Telegram-Init-Data":auth.toString(),"Content-Type":"application/json"};
 const server=createHealthServer(()=>({ready:true}),createCityMiniHandler({botToken:token,allowedUsers:new Set([123]),cityText:f.run})).listen(0,"127.0.0.1");
 await once(server,"listening");
 const root="http://127.0.0.1:"+server.address().port;
 const post=async p=>{const r=await fetch(root+"/city-text-send",{method:"POST",headers,body:JSON.stringify(p)});assert.equal(r.status,200);return r.json();};
 const get=async()=>await (await fetch(root+"/city-text",{headers})).json();
 try{
  assert.equal((await fetch(root+"/city-text")).status,401);
  assert.match(recent(await post(payload(quote,1))),/25\s?000.*2 игровых часа/u);
  assert.equal(f.row.world_state.living_world_city_economy.accounts.length,1);
  assert.doesNotMatch(JSON.stringify(await post(payload("Да",2,other.id))),/Квитанция/u);
  assert.match(recent(await post(payload("Оплатить 26 000",3))),/Ничего не списано/u);
  f.tick(now+100);
  const payment=payload("Оплатить 25 000",4);
  assert.match(recent(await post(payment)),/Квитанция № [0-9a-f]{8}/u);
  const paid=f.row.world_state[SECURITY_FIELD];
  const rev=f.row.world_state.living_world_phone_revision;
  const before=f.writes;
  await post(payment);assert.equal(f.writes,before);
  assert.match(recent(await post(payload("Оплатить 25 000",5))),/повторно не списано/u);
  assert.equal(f.row.world_state.living_world_phone_revision,rev);
  const accounts=f.row.world_state.living_world_city_economy.accounts;
  assert.equal(accounts.find(a=>a.actorId===guard.id).journal.at(-1).amount,25000);
  assert.equal(accounts.find(a=>a.actorId!==guard.id).journal.at(-1).id,paid.receiptId);
  f.tick(paid.start+H);
  const arrive=(id,actor,location,recordedAt,cityMs=recordedAt,scope=worldId)=>({id,type:"arrive",worldId:scope,actorId:actor,locationId:location,cityMs,
   recordedAt:new Date(recordedAt).toISOString(),knownBy:[actor]});
  const w={...f.row.world_state,living_world_execution:{journal:[
   arrive("good",sofia.id,"hotel",paid.start+1000),
   arrive("past",sofia.id,"park",paid.start-1000),
   arrive("foreign",sofia.id,"waterfront",paid.start+4500,paid.start+4500,"another-world"),
   arrive("private",sofia.id,"hotelroom",paid.start+5000)
  ]},living_world_hotel_booking:{version:1,worldId,id:"80000000-0000-4000-8000-000000000050",hostId:sofia.id,guestId:other.id,
   roomId:"hotelroom",status:"accepted",createdAt:paid.start-60000,expiresAt:paid.start-60000+6*H,
   acceptedAt:paid.start+200,checkedInAt:null,revision:1}};
  f.setWorld(w);
  assert.doesNotMatch(recent(await get()),/подтвердить за время/u);
  f.tick(paid.due);
  f.setWorld(advanceSecurityAssignment({world:f.row.world_state,worldId,roster,cityMs:paid.due,realMs:paid.due}));
  const last=recent(await get());
  assert.match(last,/София прибыла: Гостиница/u);
  assert.doesNotMatch(last,/заселение|Михаил|Парк|Набережная|Номер/u);
  assert.doesNotMatch(JSON.stringify(readCityText({world:f.row.world_state,worldId,roster,cityMs:paid.due,viewerId:other.id})),/Квитанция|Гостиница/u);
  assert.match(recent(await post(payload("Открой флешку",6))),/нет/u);
 }finally{server.close();}
});
test("no balance, declined quote and settled hotel stay remain separate facts",async()=>{
 const no=fixture(false);
 await no.run(123,payload(quote,10));
 assert.match(recent(await no.run(123,payload("Оплатить 25 000",11))),/Ничего не списано/u);
 assert.equal(no.row.world_state.living_world_city_economy,undefined);
 assert.match(recent(await no.run(123,payload("Нет",12))),/не начинаю/u);
 const f=fixture();await f.run(123,payload(quote,13));f.tick(now+100);await f.run(123,payload("Оплатить 25 000",14));
 const paid=f.row.world_state[SECURITY_FIELD];
 f.setWorld({...f.row.world_state,living_world_hotel_booking:{version:1,worldId,id:"80000000-0000-4000-8000-000000000050",hostId:sofia.id,guestId:other.id,
  roomId:"hotelroom",status:"checked_out",createdAt:paid.start-60000,expiresAt:paid.start-60000+6*H,
  acceptedAt:paid.start+200,checkedInAt:paid.start+6000,revision:3}});
 f.tick(paid.due);
 assert.match(recent(await f.run(123)),/подтверждено заселение Софии.*Михаил/u);
 const text=recent(await f.run(123,payload("Открой флешку",15)));
 assert.match(text,/Флешка.*Внутри номера камер нет/u);
 assert.doesNotMatch(text,/Измена/u);
});

test("hotel request can use an earlier confirmed registration, but an expired invitation isn't a lead",async()=>{
 const f=fixture(),base=f.row.world_state;
 const hotel={version:1,worldId,id:"80000000-0000-4000-8000-000000000050",hostId:sofia.id,guestId:other.id,
   roomId:"hotelroom",status:"expired",createdAt:now-7*H,expiresAt:now-H,
   acceptedAt:now-2*H,checkedInAt:null,revision:2};
 f.setWorld({...base,living_world_hotel_booking:hotel});
 assert.match(recent(await f.run(123,payload("Проверь гостиницу",21))),/платить не надо/u);
 f.setWorld({...f.row.world_state,living_world_hotel_booking:{...hotel,status:"checked_out",checkedInAt:now-H-100,revision:3}});
 assert.match(recent(await f.run(123,payload("Достань запись гостиницы",22))),/проверю запись гостиницы.*25\s?000/u);
 assert.doesNotMatch(recent(await f.run(123)),/Михаил/u);
 f.tick(now+100);await f.run(123,payload("Оплатить 25 000",23));
 f.tick(now+100+2*H);
 assert.match(recent(await f.run(123,payload("Открой флешку",24))),/Стойка регистрации.*Михаил/u);
});
