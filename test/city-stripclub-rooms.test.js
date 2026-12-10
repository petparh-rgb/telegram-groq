import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {readFile} from "node:fs/promises";
import {cityView,createCityNavigation,getCityLocation,STRIP_CLUB_ROOM_IDS,validateCityMove} from "../src/city-navigation.js";
import {isClubRoom} from "../src/night-club.js";
import {buildCityMeeting,cityMeetingButtons,localPrivateMeetingPresence} from "../src/city-meetings.js";
import {isPublicMovementLocation,normalizePublicLocation,projectWorldLocation} from "../src/city-world-location.js";
import {residentPublicLocationAllowed} from "../src/city-routines.js";
import {isPrivateResidentRoom,mergeResidentPrivatePosition} from "../src/city-private-position.js";
import {advanceSofiaPrivateEncounters,privateEncounterZone} from "../src/sofia-private-encounters.js";
import {cityMiniScript} from "../src/city-mini-page.js";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {createHealthServer} from "../src/health-server.js";
const time=(hhmm)=>new Date("2026-12-10T"+hhmm+":00Z");
const night=time("22:00"), closed=time("06:00"), justBefore=time("21:59");
const club="stripclub", vip="stripclubvip", room="stripclubprivate", wash="stripclubrestroom", stall="stripclubstall";
const sofia={id:"a68131a1-65b5-4fcc-a948-6ac7bc136c70",name:"София",age:27};
const artem={id:"0129819b-5b1b-4509-bca6-8b4fc08f99ca",name:"Артём",age:30};

test("club interior has three directly usable rooms and a one-way escape from a closed booth",()=>{
 assert.deepEqual(STRIP_CLUB_ROOM_IDS,[vip,room,wash,stall]);
 for(const id of STRIP_CLUB_ROOM_IDS){
  const area=getCityLocation(id);
  assert.equal(area.parent,club);
  assert.equal(area.adultOnly,true);
  assert.equal(isClubRoom(id),false);
  assert.equal(validateCityMove("nightclub",id,night),null);
  assert.equal(validateCityMove("center",id,night),null);
 }
 assert.deepEqual(cityView({location_id:club},night).neighbors.map(v=>v.id),["center",vip,room,wash]);
 assert.deepEqual(cityView({location_id:club},closed).neighbors.map(v=>v.id),["center"]);
 for(const id of [vip,room,wash]){
  assert.equal(validateCityMove(club,id,justBefore),null);
  assert.equal(validateCityMove(club,id,night)?.id,id);
  assert.equal(validateCityMove(id,club,closed)?.id,club);
 }
 for(const now of [night,closed]){
  assert.equal(validateCityMove(wash,stall,now),null);
  assert.equal(validateCityMove(stall,wash,now)?.id,wash);
 }
 assert.equal(validateCityMove(club,"center",closed)?.id,"center");
 assert.equal(validateCityMove("clublounge","clubvip",night)?.id,"clubvip");
});

test("common area permits an ordinary in-person conversation; private room only exact local guests",()=>{
 const observed={characterId:sofia.id,locationId:wash,presenceSource:"observed"};
 assert.equal(isPublicMovementLocation(wash),true);
 assert.equal(residentPublicLocationAllowed(sofia,wash,night),true);
 assert.equal(residentPublicLocationAllowed(sofia,wash,closed),false);
 const meet=(id,presence,now=night)=>buildCityMeeting({character:sofia,locationId:id,expectedLocationId:id,presence,now});
 assert.match(meet(wash,observed).scene,/общей зоне у умывальников/);
 assert.equal(meet(wash,observed,closed),null);
 assert.equal(meet(vip,observed),null);
 assert.equal(Buffer.byteLength(cityMeetingButtons([observed],wash)[0].callback),64);
 assert.equal(normalizePublicLocation(room),null);
 const person={private_zone_id:room,private_zone_at:night.toISOString()};
 assert.equal(projectWorldLocation({world_state:{per_character:{[sofia.id]:person}}},sofia.id,night),null);
 const local=(locationId,cityNow=night)=>localPrivateMeetingPresence({character:sofia,person,locationId,now:night,cityNow});
 assert.equal(local(club),null);
 assert.equal(local(room,closed),null);
 assert.equal(local(room).presenceSource,"local_confirmed");
 assert.ok(meet(room,local(room)));
 assert.equal(meet(room,{...local(room),presenceSource:"observed"}),null);
});

test("booth cannot be opened automatically by model positions, shared occupancy, or single generated consent flag",()=>{
 const at=night.toISOString();
 const update={private_zone_id:stall};
 assert.equal(isPublicMovementLocation(stall),false);
 assert.equal(isPrivateResidentRoom(stall),false);
 assert.equal(mergeResidentPrivatePosition({},update,at).private_zone_id,null);
 assert.equal(privateEncounterZone(stall),"");
 const people={[sofia.id]:update,[artem.id]:update};
 const scene={zone_id:stall,participant_ids:[sofia.id,artem.id],consent:true,intimacy:"finished",summary:"Двое остались наедине."};
 assert.deepEqual(advanceSofiaPrivateEncounters([], [sofia,artem],people,{recordedAt:at,cityAt:at,maxLocationId:wash,scene}),[]);
});

test("City web movement endpoint persists room, denies booth and permits egress after hours",async()=>{
 const token="test-token", userId=123;
 const auth=new URLSearchParams({user:JSON.stringify({id:userId}),auth_date:String(Math.floor(Date.now()/1000)),query_id:"test"});
 const secret=createHmac("sha256","WebAppData").update(token).digest();
 const check=[...auth].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+"="+v).join("\n");
 auth.set("hash",createHmac("sha256",secret).update(check).digest("hex"));
 let current="center", cityNow=night, writes=0;
 const nav=createCityNavigation({resolveWorldId:async id=>{assert.equal(id,userId);return "world";},
  runExclusive:async (_,task)=>task(),cityNow:async()=>cityNow,db:async(_table,_query,method,value)=>{
   if(method==="POST"){current=value.location_id;writes++;}
   return [{world_id:"world",location_id:current}];
  }});
 const handler=createCityMiniHandler({botToken:token,allowedUsers:new Set([userId]),
  loadState:async id=>({view:await nav.view(id),cityNow,paused:false,visitors:[]}),
  moveState:async (id,from,to,{stepOnly})=>({view:await nav.move(id,to,{directFrom:from,stepOnly}),cityNow,paused:false,visitors:[]})});
 const server=createHealthServer(()=>({ready:true}),handler);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const base="http://127.0.0.1:"+server.address().port;
 const headers={"X-Telegram-Init-Data":auth.toString()};
 const move=(from,to,step=true)=>fetch(base+"/city-move",{method:"POST",
  headers:{...headers,"X-City-From":from,"X-City-To":to,...(step?{"X-City-Step":"1"}:{})}});
 try{
  assert.equal((await move("center",club)).status,200);
  assert.equal((await move(club,wash)).status,200);
  assert.equal((await move(wash,stall)).status,409);
  assert.equal((await move(wash,stall,false)).status,409);
  const reopened=await (await fetch(base+"/city-api",{headers})).json();
  assert.equal(reopened.currentId,wash);
  assert.notEqual(reopened.locations.find(l=>l.id===wash).links.includes(stall),true);
  cityNow=closed;
  assert.equal((await move(wash,club)).status,200);
  assert.equal((await move(club,vip)).status,409);
  assert.equal((await move(club,"center")).status,200);
  assert.equal(writes,4);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("all four new 2D rooms suppress automated and manual 3D entry",()=>{
 assert.ok(cityMiniScript.includes("const twoDOnlyRooms=new Set("+JSON.stringify(STRIP_CLUB_ROOM_IDS)+")"));
 assert.match(cityMiniScript,/if\(!locationWindow.open\|\|!canOpenGym\(location\)/u);
 assert.match(cityMiniScript,/gymButton.hidden=!canOpenGym\(current\)/u);
});

test("migration expands the existing allowlist without rewriting rows",async()=>{
 const sql=await readFile(new URL("../sql/city-stripclub-rooms.sql",import.meta.url),"utf8");
 assert.match(sql,/pg_get_expr\(c\.conbin, c\.conrelid\)/u);
 assert.match(sql,/CHECK \(\(%s\) OR location_id IN \(%L, %L, %L, %L\)\)/u);
 assert.match(sql,/current_rule, 'stripclubvip', 'stripclubprivate', 'stripclubrestroom', 'stripclubstall'/u);
 assert.doesNotMatch(sql,/UPDATE public\.bot_city_positions/u);
});
