import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {once} from "node:events";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {createHealthServer} from "../src/health-server.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {advanceSofiaPhotoPosts,rosterSofiaPhotoAssets,sofiaPhotoWorkDue} from "../src/city-sofia-photo-posts.js";
import {isCitySocialScene,readCitySocialArt} from "../src/city-social-art.js";
import {readCitySocial,changeCitySocialLike} from "../src/city-social.js";
const H=3600000,worldId="sofia-feed-test";
const start=Date.parse("2026-12-13T04:00:00Z");
const roster=[{id:citySofiaId,name:"София",age:28}];
const params=(world={},overrides={})=>({world,worldId,roster,realMs:start,cityMs:start,...overrides});
const assetMap=new Map([["bookshop",start+8*24*H],["park-bench",start+8*24*H],["late-piano",start+8*24*H],
 ["sofia-photo-workout",null],["sofia-photo-red",null],["sofia-photo-denim",null]]);
const advance=(world={},overrides={})=>advanceSofiaPhotoPosts({...params(world,overrides),assets:assetMap});
const event=(id,locationId,when,extra={})=>({id:"lw-"+id,type:"arrive",worldId,actorId:citySofiaId,
 locationId,recordedAt:new Date(when-35*60_000).toISOString(),cityMs:when-1*H,description:"Не показывать приватные имена",...extra});
const scenes=(world,overrides)=>readCitySocial(params(world,overrides)).posts.map(post=>post.scene);

test("Sofia releases a previously approved future-dated draft once without inventing a current visit",()=>{
 const world=advance();
 assert.equal(world.city_sofia_photo_posts.posts.length,1);
 assert.equal(world.city_sofia_photo_posts.posts[0].scene,"bookshop");
 const extraPublications=[{scene:"bookshop",at:start+8*24*H}];
 const posts=readCitySocial(params(world,{extraPublications})).posts;
 const post=posts.find(p=>p.scene==="bookshop");
 assert.match(post.title,/Из черновиков/);
 assert.equal(posts.filter(p=>p.scene==="bookshop").length,1);
 assert.equal(advance(world),world);
 const later={cityMs:start+9*24*H,realMs:start+2*H,extraPublications};
 const roundtrip=readCitySocial(params(world,later)).posts.filter(p=>p.scene==="bookshop");
 assert.deepEqual(roundtrip,[post]);
 const liked=changeCitySocialLike(params(world,{extraPublications}),{id:post.id,liked:true});
 assert.equal(liked.value.ids[0],post.id);
});

test("photo publication selects an approved match only after a real public arrival, preserves its feed identity, and skips private evidence",()=>{
 const at=start+16*H;
 const world=advance(), journal=[
  event(2,"gymweights",at),
  event(3,"homebathroom",at,{cityMs:at}),
  event(4,"park",at,{worldId:"different-world",cityMs:at}),
  event(5,"park",at,{recordedAt:new Date(at-1000).toISOString(),cityMs:at}),
 ];
 const before={...world,living_world_execution:{journal}};
 const old=readCitySocial(params(before,{realMs:at,cityMs:at})).posts.find(p=>p.characterId===citySofiaId&&p.title==="У зала");
 const current=advance(before,{realMs:at,cityMs:at});
 const posts=readCitySocial(params(current,{realMs:at,cityMs:at})).posts;
 const photo=posts.find(p=>p.scene==="sofia-photo-workout");
 assert.equal(current.city_sofia_photo_posts.posts.at(-1).arrivalId,"lw-2");
 assert.ok(photo);
 assert.ok(old, "the arrival already had a generic post");
 assert.equal(photo.id,old.id);
 assert.doesNotMatch(JSON.stringify(posts),/lw-2|приватные имена|homebathroom|gymweights/i);
 assert.ok(!scenes(current,{realMs:at,cityMs:at,mature:true}).includes(photo.scene));
 assert.equal(isCitySocialScene(photo.scene,false),true);
 assert.equal(isCitySocialScene(photo.scene,true),false);
 assert.equal(isCitySocialScene("sofia-photo-red",false),false);
 assert.equal(isCitySocialScene("sofia-photo-red",true),true);
});

test("night drafts remain opted-in only; a paused or other-world ledger never schedules a post",()=>{
 const at=Date.parse("2026-12-13T21:00:00Z");
 let world=advance({}, {realMs:at,cityMs:at});
 world=advance(world,{realMs:at+H,cityMs:at+H});
 assert.ok(scenes(world,{realMs:at+H,cityMs:at+H,mature:true}).includes("late-piano"));
 assert.ok(!scenes(world,{realMs:at+H,cityMs:at+H}).includes("late-piano"));
 assert.equal(advance(world,{worldId:"elsewhere",realMs:at+4*H,cityMs:at+4*H}),world);
 const paused={city_clock:{paused:true,revision:1,rate:4,realAnchorMs:at,cityAnchorMs:at}};
 assert.equal(sofiaPhotoWorkDue(paused,worldId,at+H),false);
 assert.equal(advance(paused,{realMs:at+H,cityMs:at+H}),paused);
});

test("approved media inventory uses bounded metadata queries and rejects another world's assets",async()=>{
 const assets=await rosterSofiaPhotoAssets(async(table,query)=>{
  assert.equal(query.world_id,"eq."+worldId);
  assert.doesNotMatch(query.select,/base64|data/);
  if(table==="city_social_art")return [{world_id:worldId,scene_key:"bookshop",published_at_city:new Date(start+H).toISOString()},
    {world_id:"elsewhere",scene_key:"late-piano"}];
  return [{world_id:worldId,look:"wardrobe-v2-sport-black"},
    {world_id:"elsewhere",look:"wardrobe-v2-home-satin-black-lace"}];
 },worldId);
 assert.deepEqual([...assets.entries()],[["bookshop",start+H],["sofia-photo-workout",null]]);
});

test("signed browser feed links the right approved photo; the artwork request is still private",async()=>{
 const token="test-token";
 const unsigned=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"test",user:JSON.stringify({id:123})});
 const secret=createHmac("sha256","WebAppData").update(token).digest();
 unsigned.set("hash",createHmac("sha256",secret).update([...unsigned].map(([k,v])=>k+"="+v).join("\n")).digest("hex"));
 const startWorld=advance();
 const at=start+16*H;
 const world=advance({...startWorld,living_world_execution:{journal:[event(2,"gymweights",at)]}},{realMs:at,cityMs:at});
 const feed=mature=>readCitySocial(params(world,{realMs:at,cityMs:at,mature}));
 const bytes=readFileSync(new URL("../data/city-character-cutouts/sofia-gym.webp",import.meta.url));
 const handler=createCityMiniHandler({botToken:token,allowedUsers:new Set([123]),citySocial:async(user,mature)=>feed(mature),
  citySocialArt:async(user,scene,mature)=>{
   if(!feed(mature).posts.some(post=>post.scene===scene))return null;
   return readCitySocialArt(async(table,q)=>{
    assert.equal(table,"city_sofia_wardrobe");
    assert.equal(q.world_id,"eq."+worldId);
    assert.equal(q.look,"eq.wardrobe-v2-sport-black");
    return [{data_base64:bytes.toString("base64")}];
   },worldId,scene,mature);
  }});
 const server=createHealthServer(()=>({ready:true}),handler);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port;
 try{
  const headers={"X-Telegram-Init-Data":unsigned.toString(),"X-City-Social-Mode":"public"};
  const res=await fetch(url+"/city-social",{headers});assert.equal(res.status,200);
  const scene=(await res.json()).feed.posts.find(p=>p.scene==="sofia-photo-workout").scene;
  const art=await fetch(url+"/city-social-art",{headers:{...headers,"X-City-Social-Scene":scene}});assert.equal(art.status,200);
  assert.deepEqual(Buffer.from(await art.arrayBuffer()),bytes);
  assert.equal((await fetch(url+"/city-social-art",{headers:{"X-City-Social-Mode":"public","X-City-Social-Scene":scene}})).status,401);
  assert.equal((await fetch(url+"/city-social-art",{headers:{...headers,"X-City-Social-Mode":"mature","X-City-Social-Scene":scene}})).status,404);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("visible engagement can change Sofia's subsequent editorial choice, but never invents a visit",async()=>{
 const {formatSofiaPhotoInterest}=await import("../src/city-sofia-social-influence.js");
 const {readSofiaPublicPhotoTopics}=await import("../src/city-sofia-photo-posts.js");
 const assets=new Map([["park-bench",start+8*24*H],["sofia-photo-workout",null],["sofia-photo-denim",null]]);
 const initial=advanceSofiaPhotoPosts({...params(),assets});
 const post=readCitySocial(params(initial)).posts.find(p=>p.scene==="park-bench");
 const at=start+16*H, sources=[event(11,"gymweights",at),event(10,"park",at-2*H)];
 const reply=id=>({id:id.repeat(32),postId:post.id,actorId:"a68131a1-65b5-4fcc-a948-00000000000"+id,mode:"public",at:start+H,text:"Фото понравилось"});
 const warm={...initial,living_world_execution:{journal:sources},city_social_resident_comments:{version:1,worldId,items:[reply("2"),reply("3")]}};
 const moodInput={world:warm,worldId,cityMs:at,photos:readSofiaPublicPhotoTopics(warm,worldId,at)};
 assert.match(formatSofiaPhotoInterest({...moodInput,actorId:citySofiaId}),/прогулки в парке/u);
 assert.equal(formatSofiaPhotoInterest({...moodInput,actorId:"another-actor"}),"");
 const influenced=advanceSofiaPhotoPosts({...params(warm,{cityMs:at,realMs:at}),assets});
 assert.equal(influenced.city_sofia_photo_posts.posts.at(-1).arrivalId,"lw-10");
 const wrong={...warm,city_social_resident_comments:{version:1,worldId,items:[{...reply("2"),mode:"mature"},reply("3")]}};
 const ordinary=advanceSofiaPhotoPosts({...params(wrong,{cityMs:at,realMs:at}),assets});
 assert.equal(ordinary.city_sofia_photo_posts.posts.at(-1).arrivalId,"lw-11");
 const noPark={...warm,living_world_execution:{journal:[sources[0]]}};
 assert.equal(advanceSofiaPhotoPosts({...params(noPark,{cityMs:at,realMs:at}),assets}).city_sofia_photo_posts.posts.at(-1).arrivalId,"lw-11");
});

test("all 25 approved wardrobe looks can supply a purposeful post without exposing a home visit",async()=>{
 const {citySofiaWardrobe}=await import("../src/city-sofia-wardrobe.js");
 const {sofiaPhotoCopy}=await import("../src/city-sofia-photo-posts.js");
 const assets=await rosterSofiaPhotoAssets(async(table,query)=>{
  assert.doesNotMatch(query.select,/data_base64/u);
  return table==="city_sofia_wardrobe"?citySofiaWardrobe.map(([id])=>({world_id:worldId,look:"wardrobe-"+id})):[];
 },worldId);
 assert.equal(assets.size,25);
 assert.equal(new Set([...assets.keys()].map(k=>sofiaPhotoCopy(k).look)).size,25);

 let world=advanceSofiaPhotoPosts({...params(),assets});
 assert.equal(world.city_sofia_photo_posts.posts.length,1);
 assert.equal(world.city_sofia_photo_posts.posts[0].scene,"sofia-photo-reading");
 assert.equal(world.city_sofia_photo_posts.posts[0].arrivalId,null);
 const cover=readCitySocial(params(world)).posts.find(x=>x.scene==="sofia-photo-reading");
 assert.ok(cover);
 assert.ok(readCitySocial(params(world,{cityMs:start+H,realMs:start+H})).posts.some(x=>x.id===cover.id));
 assert.doesNotMatch(cover.text,/сейчас дома|сегодня была|спальня/u);

 const late=Date.UTC(2026,11,13,22);
 world=advanceSofiaPhotoPosts({...params(world,{realMs:late,cityMs:late}),assets});
 world=advanceSofiaPhotoPosts({...params(world,{realMs:late+H,cityMs:late+H}),assets});
 const evening=readCitySocial(params(world,{realMs:late+H,cityMs:late+H,mature:true})).posts;
 assert.ok(evening.some(x=>x.scene==="sofia-photo-cherry-note"));
 assert.equal(isCitySocialScene("sofia-photo-cherry-note",false),false);
 assert.ok(!readCitySocial(params(world,{realMs:late+H,cityMs:late+H})).posts.some(x=>x.scene==="sofia-photo-cherry-note"));
 assert.equal(new Set(world.city_sofia_photo_posts.posts.map(x=>x.scene)).size,world.city_sofia_photo_posts.posts.length);
});

test("the four new editorial assets are separate, scoped, and not recycled on future ticks",async()=>{
 const names=["sofia-editorial-gallery-blue","sofia-editorial-flowers-suede","sofia-editorial-park-riding","sofia-editorial-terrace-velvet"];
 const assets=await rosterSofiaPhotoAssets(async(table,query)=>{
  if(table!=="city_social_art")return [];
  for(const name of names)assert.ok(query.scene_key.includes(name));
  return names.map(scene_key=>({world_id:worldId,scene_key,published_at_city:null}));
 },worldId);
 const at=Date.parse("2026-12-13T21:00:00Z");
 let world={living_world_execution:{journal:[event(89,"parkmain",at)]}};
 for(let i=0;i<9;i++){
  const when=at+i*24*H;
  world=advanceSofiaPhotoPosts({...params(world,{cityMs:when,realMs:when}),assets});
 }
 const entries=world.city_sofia_photo_posts.posts;
 assert.equal(entries.length,4);
 assert.deepEqual(new Set(entries.map(entry=>entry.scene)),new Set(names));
 assert.equal(entries.find(entry=>entry.scene===names[3]).arrivalId,null);
 for(const name of names)assert.equal(isCitySocialScene(name,name===names[3]),true);
 assert.equal(isCitySocialScene(names[3],false),false);
});
