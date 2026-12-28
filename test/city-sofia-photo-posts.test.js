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
 ["sofia-location-gym",null],["sofia-photo-red",null],["sofia-location-park",null]]);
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
 const photo=posts.find(p=>p.scene==="sofia-location-gym");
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
 assert.equal(assets.get("bookshop"),start+H);
 assert.equal(assets.has("late-piano"),false);
 assert.equal(assets.has("sofia-photo-workout"),false);
 assert.equal(assets.has("sofia-location-gym"),true);
 assert.equal(assets.has("sofia-location-park"),true);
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
 const bytes=readFileSync(new URL("../data/city-social-location/gym.webp",import.meta.url));
 const handler=createCityMiniHandler({botToken:token,allowedUsers:new Set([123]),citySocial:async(user,mature)=>feed(mature),
  citySocialArt:async(user,scene,mature)=>{
   if(!feed(mature).posts.some(post=>post.scene===scene))return null;
   return readCitySocialArt(async()=>assert.fail("scene art does not query the wardrobe"),worldId,scene,mature);
  }});
 const server=createHealthServer(()=>({ready:true}),handler);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port;
 try{
  const headers={"X-Telegram-Init-Data":unsigned.toString(),"X-City-Social-Mode":"public"};
  const res=await fetch(url+"/city-social",{headers});assert.equal(res.status,200);
  const scene=(await res.json()).feed.posts.find(p=>p.scene==="sofia-location-gym").scene;
  const art=await fetch(url+"/city-social-art",{headers:{...headers,"X-City-Social-Scene":scene}});assert.equal(art.status,200);
  assert.deepEqual(Buffer.from(await art.arrayBuffer()),bytes);
  assert.equal((await fetch(url+"/city-social-art",{headers:{"X-City-Social-Mode":"public","X-City-Social-Scene":scene}})).status,401);
  assert.equal((await fetch(url+"/city-social-art",{headers:{...headers,"X-City-Social-Mode":"mature","X-City-Social-Scene":scene}})).status,404);
 }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
});

test("visible engagement can change Sofia's subsequent editorial choice, but never invents a visit",async()=>{
 const {formatSofiaPhotoInterest}=await import("../src/city-sofia-social-influence.js");
 const {readSofiaPublicPhotoTopics}=await import("../src/city-sofia-photo-posts.js");
 const assets=new Map([["park-bench",start+8*24*H],["sofia-location-gym",null],["sofia-location-park",null]]);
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

test("old wardrobe discussions survive without displaying studio art; fresh publishing requires location photos",async()=>{
 const {citySofiaWardrobe}=await import("../src/city-sofia-wardrobe.js");
 const assets=await rosterSofiaPhotoAssets(async(table,query)=>{
  assert.equal(table,"city_social_art");
  assert.doesNotMatch(query.select,/data_base64/u);
  return [];
 },worldId);
 assert.equal(assets.size,85);
 assert.equal(citySofiaWardrobe.length,27);
 const empty={};
 assert.equal(advanceSofiaPhotoPosts({...params(empty),assets}),empty);
 const legacy={city_sofia_photo_posts:{version:1,worldId,startedAt:start,checkedAt:start,
  posts:[{scene:"sofia-photo-reading",at:start,realAt:start,arrivalId:null},{scene:"sofia-photo-plaid",at:start+1,realAt:start+1,arrivalId:null}]}};
 const post=readCitySocial(params(legacy,{cityMs:start+1})).posts.find(x=>x.title==="Рубашка вместо пледа");
 assert.ok(post);
 assert.equal(post.scene,undefined);
 assert.ok(changeCitySocialLike(params(legacy,{cityMs:start+1}),{id:post.id,liked:true}).value.ids.includes(post.id));
 assert.equal(await readCitySocialArt(async()=>assert.fail("never read wardrobe blobs"),worldId,"sofia-photo-plaid",false),null);
 const retro=readCitySocial(params(legacy)).posts.find(x=>x.title==="Плед не обязателен");
 assert.equal(retro.scene,"sofia-photo-reading");
 assert.ok(await readCitySocialArt(async()=>assert.fail("no external source"),worldId,retro.scene,false));
});

test("editorial locations cannot turn into unverified visits and cannot be reused",async()=>{
 const names=["sofia-editorial-gallery-blue","sofia-editorial-flowers-suede","sofia-editorial-park-riding","sofia-editorial-terrace-velvet"];
 const assets=await rosterSofiaPhotoAssets(async(table,query)=>{
  assert.equal(table,"city_social_art");
  for(const name of names)assert.ok(query.scene_key.includes(name));
  return names.map(scene_key=>({world_id:worldId,scene_key,published_at_city:null}));
 },worldId);
 const at=Date.parse("2026-12-13T21:00:00Z");
 let world={living_world_execution:{journal:[event(89,"parkmain",at)]}};
 for(let i=0;i<9;i++){
  const when=at+i*24*H;
  world=advanceSofiaPhotoPosts({...params(world,{cityMs:when,realMs:when}),assets});
 }
 assert.deepEqual(world.city_sofia_photo_posts.posts.map(({scene,arrivalId})=>[scene,arrivalId]),[["sofia-location-park","lw-89"]]);
 assert.equal(isCitySocialScene(names[3],false),false);
});

test("each contextual photo has a distinct file and is picked only for a matching venue",async()=>{
 const assets=await rosterSofiaPhotoAssets(async()=>[],worldId);
 const at=Date.UTC(2026,11,13,22);
 const bytes=new Set();
 for(const [suffix,venue] of [["cafe","cafecounter"],["gym","gymweights"],["park","parkmain"],["restaurant","resthall"]]){
  const world=advanceSofiaPhotoPosts({...params({living_world_execution:{journal:[event(91,venue,at)]}},{realMs:at,cityMs:at}),assets});
  const entry=world.city_sofia_photo_posts.posts[0];
  assert.equal(entry.scene,"sofia-location-"+suffix);
  assert.equal(entry.arrivalId,"lw-91");
  const art=await readCitySocialArt(async()=>assert.fail("no asset lookup"),worldId,entry.scene,false);
  assert.equal(art.contentType,"image/webp");
  bytes.add(art.bytes.toString("base64"));
 }
 const world=advanceSofiaPhotoPosts({...params({living_world_execution:{journal:[event(92,"resthall",at)]}},{realMs:at,cityMs:at}),assets:new Map([["sofia-location-mesh",null]])});
 assert.equal(world.city_sofia_photo_posts.posts[0].scene,"sofia-location-mesh");
 assert.equal(await readCitySocialArt(async()=>[],worldId,"sofia-location-mesh",false),null);
 assert.ok(await readCitySocialArt(async()=>[],worldId,"sofia-location-mesh",true));
 const {sofiaPhotoCopy}=await import("../src/city-sofia-photo-posts.js");
 const {citySofiaWardrobe}=await import("../src/city-sofia-wardrobe.js");
 const wardrobe=new Set(citySofiaWardrobe.map(([id])=>id));
 for(const key of ["gym","cafe","restaurant","mesh"])assert.ok(wardrobe.has(sofiaPhotoCopy("sofia-location-"+key).outfitId));
 assert.equal(bytes.size,4);
});

test("the owner-requested shoreline photo uses ordinary public feed and private asset access", async()=>{
 const scene="sofia-vacation-beach";
 const world={city_sofia_photo_posts:{version:1,worldId,startedAt:start,checkedAt:start,
   posts:[{scene,at:start,realAt:start,arrivalId:null}]}};
 const post=readCitySocial(params(world)).posts.find(p=>p.scene===scene);
 assert.equal(post?.title,"У самой воды");
 assert.equal(post?.characterId,citySofiaId);
 assert.doesNotMatch(post.text,/Артём|Влад|Дмитрий/u);
 assert.equal(isCitySocialScene(scene,true),false);
 assert.ok(!scenes(world,{mature:true}).includes(scene));
 assert.ok(!scenes({}).includes(scene));
 const bytes=readFileSync(new URL("../data/city-social-location/sofia-vacation-beach.webp",import.meta.url));
 const media=await readCitySocialArt(async()=>assert.fail("Bundled beach photo must not read the database"),worldId,scene,false);
 assert.deepEqual(media?.bytes,bytes);
});
