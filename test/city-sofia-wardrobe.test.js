import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {citySofiaId,citySofiaWardrobe,citySofiaPoseLooks,isCitySofiaWardrobeLook,readCitySofiaWardrobe} from "../src/city-sofia-wardrobe.js";
import {cityCharacterCutout,citySofiaAvatarLook} from "../src/city-character-cutouts.js";
import {cityMiniHtml} from "../src/city-mini-page.js";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {createHealthServer} from "../src/health-server.js";
const token="fixture-city-token",user=123;
const asset=cityCharacterCutout(citySofiaId);
const look="wardrobe-v2-sport-black";
const signed=()=>{
  const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"test",user:JSON.stringify({id:user})});
  const data=[...params].map(([k,v])=>k+"="+v).join("\n");
  params.set("hash",createHmac("sha256",createHmac("sha256","WebAppData").update(token).digest()).update(data).digest("hex"));
  return params.toString();
};

test("25 outfits plus three legacy poses and wardrobe label are consistent",()=>{
  assert.equal(citySofiaWardrobe.length,25);
  for(const [id] of citySofiaWardrobe){
    assert.ok(isCitySofiaWardrobeLook("wardrobe-"+id));
    assert.ok(cityMiniHtml.includes('value="wardrobe-'+id+'"'));
  }
  assert.equal(citySofiaPoseLooks.length,3);
  assert.ok(citySofiaPoseLooks.every(isCitySofiaWardrobeLook));
  assert.equal(isCitySofiaWardrobeLook("wardrobe-unknown"),false);
});

test("private wardrobe only reads allowlisted variants for the scoped world and returns valid transparent WebP",async()=>{
  let reads=0;
  const db=async(table,params)=>{
    reads++;assert.equal(table,"city_sofia_wardrobe");
    assert.deepEqual(params,{world_id:"eq.world-alpha",look:"eq."+look,select:"data_base64",limit:"1"});
    return [{data_base64:asset.bytes.toString("base64")}];
  };
  assert.deepEqual(await readCitySofiaWardrobe(db,"world-alpha",look),asset);
  assert.equal(await readCitySofiaWardrobe(db,"","wardrobe-raw"),null);
  assert.equal(await readCitySofiaWardrobe(db,"world-alpha","../../something"),null);
  assert.equal(await readCitySofiaWardrobe(async()=>[{data_base64:"not-an-image"}],"world-alpha",look),null);
  assert.equal(await readCitySofiaWardrobe(async()=>{throw new Error()},"world-alpha",look),null);
  assert.equal(reads,1);
});

test("new wardrobe variants preserve authentication and the Sofia character boundary",async()=>{
  const reads=[];
  const h=createCityMiniHandler({botToken:token,allowedUsers:new Set([user]),loadCharacterCutout:async(id,character,requested)=>{
    reads.push([id,character,requested]);return asset;
  }});
  const s=createHealthServer(()=>({ready:true}),h);
  s.listen(0,"127.0.0.1");await once(s,"listening");
  const url="http://127.0.0.1:"+s.address().port+"/city-character-cutout";
  const request=(character,variant,auth=true)=>fetch(url,{headers:{
    ...(auth?{"X-Telegram-Init-Data":signed()}:{}),"X-City-Character":character,
    ...(variant?{"X-City-Outfit-Look":variant}:{})
  }});
  try {
    assert.equal((await request(citySofiaId,look,false)).status,401);
    assert.equal((await request("22345678-1234-1234-1234-123456789abc",look)).status,400);
    assert.equal((await request(citySofiaId,"wardrobe-invalid")).status,400);
    assert.deepEqual(reads,[]);
    const ok=await request(citySofiaId,look);
    assert.equal(ok.status,200);assert.equal(ok.headers.get("cache-control"),"no-store");
    assert.deepEqual(Buffer.from(await ok.arrayBuffer()),asset.bytes);
    assert.deepEqual(reads,[[user,citySofiaId,look]]);
  } finally{s.closeAllConnections?.();await new Promise(r=>s.close(r));}
});

test("new Sofia avatar is separate from all outfits and is only delivered in an authenticated Sofia request",async()=>{
  const avatar=cityCharacterCutout(citySofiaId,citySofiaAvatarLook), other="22345678-1234-1234-1234-123456789abc";
  assert.equal(avatar.contentType,"image/webp");
  assert.notDeepEqual(avatar.bytes,asset.bytes);
  assert.equal(cityCharacterCutout(other,citySofiaAvatarLook),null);
  const reads=[];
  const h=createCityMiniHandler({botToken:token,allowedUsers:new Set([user]),loadCharacterCutout:async(id,character,requested)=>{
    reads.push([id,character,requested]);return cityCharacterCutout(character,requested);
  }});
  const s=createHealthServer(()=>({ready:true}),h);
  s.listen(0,"127.0.0.1");await once(s,"listening");
  const url="http://127.0.0.1:"+s.address().port+"/city-character-cutout";
  const request=(character,auth=true)=>fetch(url,{headers:{
    ...(auth?{"X-Telegram-Init-Data":signed()}:{}),"X-City-Character":character,
    "X-City-Outfit-Look":citySofiaAvatarLook
  }});
  try {
    assert.equal((await request(citySofiaId,false)).status,401);
    assert.equal((await request(other)).status,400);
    assert.deepEqual(reads,[]);
    const ok=await request(citySofiaId);
    assert.equal(ok.status,200);assert.equal(ok.headers.get("cache-control"),"no-store");
    assert.deepEqual(Buffer.from(await ok.arrayBuffer()),avatar.bytes);
  } finally{s.closeAllConnections?.();await new Promise(r=>s.close(r));}
});
