import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {createHealthServer} from "../src/health-server.js";
import {loadApprovedSceneAssets,createCityVisualService} from "../src/city-visual-service.js";

const token="test-token",id="20000000-0000-0000-0000-000000000001",world="10000000-0000-0000-0000-000000000001";
const signed=(user=123)=>{
 const p=new URLSearchParams({user:JSON.stringify({id:user}),auth_date:String(Math.floor(Date.now()/1000)),query_id:"test"});
 const check=[...p.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+"="+v).join("\n");
 p.set("hash",createHmac("sha256",createHmac("sha256","WebAppData").update(token).digest()).update(check).digest("hex"));return p.toString();
};
test("scene HTTP routes require authenticated user and do not expose catalog paths",async()=>{
 let reads=0;
 const service={project:async user=>{assert.equal(user,123);return {status:"unknown",assetId:id,illustration:"environment",locationId:"clubbar",clockRevision:2,ttlMs:100000,objectKey:"secret",characterIds:["secret"]};},
 image:async(user,assetId)=>{assert.equal(user,123);reads++;return assetId===id?{bytes:Buffer.from([1,2,3]),contentType:"image/png"}:null;}};
 const handler=createCityMiniHandler({botToken:token,allowedUsers:new Set([123]),visualService:service});
 const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port,auth={"X-Telegram-Init-Data":signed()};
 try{
  assert.equal((await fetch(url+"/city-visual")).status,401);
  assert.equal((await fetch(url+"/city-scene-image",{headers:{"X-City-Asset-Id":id}})).status,401);
  assert.equal((await fetch(url+"/city-visual",{headers:{"X-Telegram-Init-Data":signed(456)}})).status,401);
  const projected=await (await fetch(url+"/city-visual",{headers:auth})).json();
  assert.deepEqual(projected,{status:"unknown",assetId:id,illustration:"environment",locationId:"clubbar",clockRevision:2,ttlMs:100000});
  assert.equal((await fetch(url+"/city-scene-image",{headers:{...auth,"X-City-Asset-Id":"../secret"}})).status,400);
  assert.equal(reads,0);
  const result=await fetch(url+"/city-scene-image",{headers:{...auth,"X-City-Asset-Id":id}});
  assert.equal(result.status,200);assert.equal(result.headers.get("cache-control"),"no-store");assert.equal(result.headers.get("content-type"),"image/png");
  assert.deepEqual(Buffer.from(await result.arrayBuffer()),Buffer.from([1,2,3]));
 }finally{server.closeAllConnections?.();await new Promise(r=>server.close(r));}
});
const state={povWorldId:world,view:{location:{id:"clubbar"},positionUpdatedAt:"2026-12-06T22:00:00Z"},viewpoint:"standing",light:"night",cityTime:{revision:1},characters:[]};
const row={id,world_id:world,location_id:"clubbar",object_key:"scenes/"+id+".png",sha256:"a".repeat(64),kind:"environment",character_ids:[],action:"environment",light:"night",viewpoint:"standing",continuity_key:null,approved:true};
test("catalog query scoped to approved assets in current exact zone",async()=>{
 let count=0;const db=async(table,params)=>{count++;assert.equal(table,"city_visual_assets");assert.equal(params.world_id,"eq."+world);assert.equal(params.location_id,"eq.clubbar");assert.equal(params.approved,"eq.true");return [row];};
 assert.equal((await loadApprovedSceneAssets(db,state)).length,1);
 assert.deepEqual(await loadApprovedSceneAssets(db,{...state,paused:true}),[]);
 assert.equal(count,1);
 await assert.rejects(loadApprovedSceneAssets(async()=>[{...row,world_id:id}],state));
 await assert.rejects(loadApprovedSceneAssets(async()=>[row,row],state));
 const s=createCityVisualService({db,loadState:async()=>state,storage:{readScene:async()=>null},now:()=>Date.parse("2026-12-06T22:03:00Z")});
 assert.equal((await s.project(123)).assetId,id);
});

test("neutral projection identifies alternate lighting and permits a longer display interval",async()=>{const s=createCityVisualService({db:async()=>[row],loadState:async()=>({...state,light:"day"}),storage:{readScene:async()=>null},now:()=>Date.parse("2026-12-06T22:03:00Z")});const p=await s.project(123);assert.equal(p.assetId,id);assert.equal(p.lightingFallback,true);assert.equal(p.ttlMs,120000);});

test("home catalog loads neutral assets only",async()=>{const hs={...state,view:{...state.view,location:{id:"homehall"}}};const h={...row,location_id:"homehall"};assert.equal((await loadApprovedSceneAssets(async()=>[h],hs)).length,1);assert.deepEqual(await loadApprovedSceneAssets(async()=>[{...h,kind:"scene",character_ids:[id],action:"talking",continuity_key:"a"}],hs),[]);});

test("location backdrop remains unchanged despite character activity or changes of game time",async()=>{
 const anyId="20000000-0000-0000-0000-000000000002";
 const any={...row,id:anyId,object_key:"scenes/"+anyId+".png",light:"any"};
 const fakeScene={...row,id:"20000000-0000-0000-0000-000000000003",kind:"scene",character_ids:[id],action:"talking",continuity_key:"confirmed"};
 let snapshot=state,reads=0,groupCalls=0,moveDuringRead=false;
 const service=createCityVisualService({
  db:async(_table,query)=>{assert.equal(query.kind,"eq.environment");return [row,any,fakeScene];},
  loadState:async()=>{throw new Error("Backdrop must use the lightweight reader");},
  loadBackdropState:async()=>snapshot,
  groupFrames:{current(){groupCalls++;}},
  storage:{readScene:async asset=>{reads++;assert.equal(asset.id,anyId);
    if(moveDuringRead)snapshot={...state,view:{location:{id:"center"},positionUpdatedAt:"next"}};
    return {bytes:Buffer.from([1,2]),contentType:"image/png"};
  }},
 });
 assert.equal(await service.backdrop(123,"cafe"),null);
 assert.equal(reads,0);
 assert.deepEqual((await service.backdrop(123,"clubbar")).bytes,Buffer.from([1,2]));
 snapshot={...state,characters:[{characterId:id}],paused:true,light:"day",cityTime:{revision:7,pending:true}};
 assert.deepEqual((await service.backdrop(123,"clubbar")).bytes,Buffer.from([1,2]));
 assert.equal(groupCalls,0);
 moveDuringRead=true;
 assert.equal(await service.backdrop(123,"clubbar"),null);
 assert.equal(reads,3);
});

test("backdrop HTTP route requires a signed identity and serves only scoped image bytes",async()=>{
 let reads=0;
 const service={backdrop:async(user,loc)=>{assert.equal(user,123);reads++;
  return loc==="clubbar"?{bytes:Buffer.from([1,2]),contentType:"image/png",objectKey:"secret"}:null;
 }};
 const handler=createCityMiniHandler({botToken:token,allowedUsers:new Set([123]),visualService:service});
 const server=createHealthServer(()=>({ready:true}),handler);server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port+"/city-location-backdrop";
 try{
  assert.equal((await fetch(url,{headers:{"X-City-Location":"clubbar"}})).status,401);
  assert.equal((await fetch(url,{headers:{"X-Telegram-Init-Data":signed(456),"X-City-Location":"clubbar"}})).status,401);
  const get=loc=>fetch(url,{headers:{"X-Telegram-Init-Data":signed(),"X-City-Location":loc}});
  assert.equal((await get("../secret")).status,404);
  assert.equal(reads,0);
  assert.equal((await get("cafe")).status,404);
  const found=await get("clubbar");
  assert.equal(found.status,200);assert.equal(found.headers.get("cache-control"),"no-store");
  assert.deepEqual(Buffer.from(await found.arrayBuffer()),Buffer.from([1,2]));
  assert.equal(reads,2);
 }finally{server.closeAllConnections?.();await new Promise(r=>server.close(r));}
});
