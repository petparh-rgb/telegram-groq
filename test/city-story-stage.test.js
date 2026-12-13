import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {resolveCityStoryStage,readCityStoryLocation,readCityStoryStage} from "../src/city-story-stage.js";
import {sofiaArtemBedroom,sofiaArtemVladBedroom,cityArtemId,cityVladId} from "../src/city-story-compositions.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {createHealthServer} from "../src/health-server.js";
import {cityVenueArt,cityVenueAsset} from "../src/city-venue-art.js";
const token="fixture-city-token",user=123;
const id="a6e6c430-71e2-4cfd-a4a5-ea1c80a6d9cd",worldId="a6e6c430-71e2-4cfd-a4a5-ea1c80a6d9ce";
const raw={id,title:"Разговор дома — София",scene:"Локация: общий дом Макса и Софии. Они находятся дома одновременно.",world_id:worldId,chat_id:String(user)};
const file={bytes:cityVenueAsset(cityVenueArt.gym.src),contentType:"image/webp"};
const signed=()=>{
  const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"test",user:JSON.stringify({id:user})});
  const data=[...params].map(([k,v])=>k+"="+v).join("\n");
  params.set("hash",createHmac("sha256",createHmac("sha256","WebAppData").update(token).digest()).update(data).digest("hex"));
  return params.toString();
};

test("scene setting matches the actual home story and does not infer a place from arbitrary words",()=>{
  assert.equal(resolveCityStoryStage(raw)?.id,"homehall");
  assert.equal(resolveCityStoryStage({...raw,scene:"Макс и София дома. Макс хочет с ней поговорить."})?.id,"homehall");
  assert.equal(resolveCityStoryStage({scene:"Локация: Ресторан. Начало."})?.id,"restaurant");
  assert.equal(resolveCityStoryStage({scene:"Локация: Домино. В рассказе есть слово Ресторан."}),null);
  assert.equal(resolveCityStoryStage({scene:"Мы обсуждаем, пойдём ли домой."}),null);
});
test("story backdrop is verified against the world, chat and unchanged story after image I/O",async()=>{
  let found=raw,reads=0,afterRead;
  const db=async(table,params)=>{
    assert.equal(table,"stories");
    assert.equal(params.id,"eq."+id);assert.equal(params.world_id,"eq."+worldId);assert.equal(params.chat_id,"eq."+user);
    return found?[found]:[];
  };
  const fetchStage=()=>readCityStoryStage({db,worldId,chatId:String(user),storyId:id,readBackdrop:async(world,place)=>{
    reads++;assert.equal(world,worldId);assert.equal(place,"homehall");afterRead?.();return file;
  }});
  assert.deepEqual(await fetchStage(),file);
  found={...raw,world_id:"elsewhere"};assert.equal(await fetchStage(),null);
  found={...raw,chat_id:"987"};assert.equal(await fetchStage(),null);
  found=raw;afterRead=()=>{found={...raw,scene:"Локация: Ресторан."};};
  assert.equal(await fetchStage(),null);assert.equal(reads,2);
});
test("active home conversation takes its verified room instead of the initial hallway",async()=>{
  let locationId="homebedroom",rowWorld=worldId,activeId=id,current=raw,reads=0,afterRead;
  const db=async(table,query)=>{
    assert.equal(query.world_id,"eq."+worldId);
    if(table==="stories")return [current];
    assert.equal(table,"bot_city_positions");
    return [{world_id:rowWorld,location_id:locationId,updated_at:"2026-12-10T08:45:00Z"}];
  };
  const lookup=(active=true,story=raw)=>readCityStoryLocation({db,worldId,chatId:String(user),story,active});
  const get=(expectedLocationId)=>readCityStoryStage({db,worldId,chatId:String(user),storyId:id,expectedLocationId,
    readActiveId:async()=>activeId,readBackdrop:async(world,room)=>{
      assert.equal(world,worldId);assert.equal(room,locationId);reads++;afterRead?.();return file;
    }});
  assert.equal((await lookup())?.id,"homebedroom");
  assert.equal((await lookup()).positionSince,"2026-12-10T08:45:00Z");
  assert.equal((await lookup(false)).positionSince,undefined);
  assert.equal((await lookup(false))?.id,"homehall");
  assert.equal((await lookup(true,{...raw,title:"Вечер дома",scene:"Локация: Гостиная."}))?.id,"homeliving");
  assert.equal(await get("homehall"),null);
  assert.equal(reads,0);
  assert.deepEqual(await get("homebedroom"),file);
  afterRead=()=>{locationId="homekitchen";};
  assert.equal(await get("homebedroom"),null);
  assert.equal(reads,2);
  assert.equal((await lookup())?.id,"homekitchen");
  locationId="center";assert.equal(await lookup(),null);
  locationId="homebedroom";rowWorld="elsewhere";assert.equal(await lookup(),null);
  rowWorld=worldId;activeId="another-story";assert.equal(await get("homebedroom"),null);
});
test("the scene image is private, with a setting marker for a story with any known participant",async()=>{
  let reads=0,scene=raw.scene,stageRoom,participants=[{characterId:citySofiaId,name:"София"}];
  const h=createCityMiniHandler({botToken:token,allowedUsers:new Set([user]),loadStoryBackdrop:async(u,s,room)=>{
    assert.equal(u,user);assert.equal(s,id);assert.equal(room,"homebedroom");reads++;return file;
  },loadStoryTranscript:async()=>({...raw,scene,...(stageRoom===undefined?{}:{stageLocationId:stageRoom}),participants,messages:[],active:true})});
  const s=createHealthServer(()=>({ready:true}),h);
  s.listen(0,"127.0.0.1");await once(s,"listening");
  const url="http://127.0.0.1:"+s.address().port;
  const auth={"X-Telegram-Init-Data":signed(),"X-Story-Id":id};
  try{
    assert.equal((await fetch(url+"/city-story-backdrop",{headers:{"X-Story-Id":id}})).status,401);
    assert.equal((await fetch(url+"/city-story-backdrop",{headers:{...auth,"X-Story-Id":"other"}})).status,400);
    assert.equal((await fetch(url+"/city-story-backdrop",{headers:{...auth,"X-Story-Location":"invalid"}})).status,400);
    assert.equal(reads,0);
    const backdrop=await fetch(url+"/city-story-backdrop",{headers:{...auth,"X-Story-Location":"homebedroom"}});
    assert.equal(backdrop.status,200);assert.equal(backdrop.headers.get("cache-control"),"no-store");
    assert.deepEqual(Buffer.from(await backdrop.arrayBuffer()),file.bytes);
    const get=async()=>await (await fetch(url+"/city-story-transcript",{headers:auth})).json();
    assert.equal((await get()).stage.id,"homehall");
    stageRoom="homebedroom";assert.equal((await get()).stage.id,"homebedroom");
    stageRoom=null;assert.equal((await get()).stage,undefined);
    stageRoom=undefined;
    participants=[{characterId:"0129819b-5b1b-4509-bca6-8b4fc08f99ca",name:"Артём"}];
    scene="Локация: Ресторан. Встреча.";
    assert.equal((await get()).stage.id,"restaurant");
    scene="Мы ещё не решили, куда пойти.";
    assert.equal((await get()).stage,undefined);
    scene="Локация: Ресторан.";
    participants=[];assert.equal((await get()).stage,undefined);
    assert.equal(reads,1);
  }finally{s.closeAllConnections?.();await new Promise(r=>s.close(r));}
});

test("the private transcript projects only the active scene's camera, without message keys",async t=>{
  const participants=[{characterId:citySofiaId,name:"София"}];
  const reply={role:"assistant",name:"София",text:"Вот и я."};
  const line={...reply,speakerId:citySofiaId,frameKey:"private-key"};
  let story={...raw,stageLocationId:"restaurant",participants,active:true,messages:[line]};
  const h=createCityMiniHandler({botToken:token,allowedUsers:new Set([user]),
    loadStoryBackdrop:async()=>file,loadStoryTranscript:async()=>story});
  const server=createHealthServer(()=>({ready:true}),h);
  server.listen(0,"127.0.0.1");await once(server,"listening");
  t.after(()=>server.close());
  const url="http://127.0.0.1:"+server.address().port+"/city-story-transcript";
  assert.equal((await fetch(url,{headers:{"X-Story-Id":id}})).status,401);
  const read=async()=>await (await fetch(url,{headers:{"X-Telegram-Init-Data":signed(),"X-Story-Id":id}})).json();
  const body=await read();
  assert.equal(body.stage.id,"restaurant");
  assert.deepEqual(body.stage.camera,{speakerId:citySofiaId,shot:"medium"});
  assert.deepEqual(body.messages,[reply]);
  assert.ok(!JSON.stringify(body).includes("private-key"));
  const current=story;
  for(const patch of [{active:false},{messages:[reply]},{messages:[{...line,speakerId:cityArtemId}]},
    {messages:[{...line,role:"user"}]},{stageLocationId:null},{participants:[]}]){
    story={...current,...patch};
    assert.equal((await read()).stage?.camera,undefined);
  }
});

test("Sofia's seated bedroom art is scoped to the opted-in, active, verified room and sole exact participant",async()=>{
  const composition="homebedroom-sofia-seated";
  const bedroom={...raw,title:"Вечер дома",scene:"Локация: Спальня."};
  let active=id,story=bedroom,position="homebedroom",members,stored,afterComposite,reads=0;
  const sofi={story_id:id,character_id:citySofiaId};
  const asset={world_id:worldId,composition_key:composition,data_base64:file.bytes.toString("base64")};
  const db=async(table,params)=>{
    if(table==="stories"){
      assert.equal(params.id,"eq."+id);assert.equal(params.world_id,"eq."+worldId);assert.equal(params.chat_id,"eq."+user);
      return [story];
    }
    if(table==="bot_city_positions"){
      assert.equal(params.world_id,"eq."+worldId);return [{world_id:worldId,location_id:position}];
    }
    if(table==="story_characters"){
      assert.deepEqual(params,{story_id:"eq."+id,select:"story_id,character_id",limit:"2"});return members;
    }
    if(table==="city_story_compositions"){
      assert.equal(params.world_id,"eq."+worldId);assert.equal(params.composition_key,"eq."+composition);
      reads++;afterComposite?.();
      if(stored instanceof Error)throw stored;
      return stored;
    }
    assert.fail("Unexpected table "+table);
  };
  const lookup=(optIn=composition,expected="homebedroom")=>readCityStoryStage({db,worldId,chatId:String(user),storyId:id,
    expectedLocationId:expected,requestedComposition:optIn,readActiveId:()=>active,readBackdrop:async()=>file});
  members=[sofi];stored=[asset];
  assert.deepEqual(await lookup(),{...file,composition});
  assert.deepEqual(await lookup(""),file);
  assert.equal(await lookup(composition,"homehall"),null);
  active="other";assert.deepEqual(await lookup(),file);active=id;
  position="homehall";assert.deepEqual(await lookup(),file);position="homebedroom";
  for(const rows of [[],[sofi,sofi],[{...sofi,character_id:"someone-else"}],[{...sofi,story_id:"other"}]]){
    members=rows;assert.deepEqual(await lookup(),file);
  }
  members=[sofi];
  story={...bedroom,world_id:"other"};assert.equal(await lookup(),null);
  story={...bedroom,chat_id:"other"};assert.equal(await lookup(),null);
  story=bedroom;
  assert.equal(reads,1);
  for(const rows of [[],new Error("table unavailable"),[asset,asset],[{...asset,world_id:"other"}],
    [{...asset,composition_key:"other"}],[{...asset,data_base64:"A".repeat(650004)}],[{...asset,data_base64:"A".repeat(32)}]]){
    stored=rows;assert.deepEqual(await lookup(),file);
  }
  stored=[asset];afterComposite=()=>{members=[];};
  assert.deepEqual(await lookup(),file);
  members=[sofi];afterComposite=()=>{active="other";};
  assert.deepEqual(await lookup(),file);
  active=id;afterComposite=()=>{story={...bedroom,world_id:"other"};};
  assert.equal(await lookup(),null);
});

test("the private route sends the composition marker only on valid bedroom opt-in",async()=>{
  const composition="homebedroom-sofia-seated";
  let reads=0;
  const h=createCityMiniHandler({botToken:token,allowedUsers:new Set([user]),loadStoryBackdrop:async(u,s,room,requested)=>{
    reads++;assert.equal(u,user);assert.equal(s,id);
    return requested?{...file,composition:requested}:file;
  }});
  const s=createHealthServer(()=>({ready:true}),h);
  s.listen(0,"127.0.0.1");await once(s,"listening");
  const url="http://127.0.0.1:"+s.address().port+"/city-story-backdrop";
  const request=(room,requested,authorized=true)=>fetch(url,{headers:{
    "X-Story-Id":id,"X-Story-Location":room,...(authorized?{"X-Telegram-Init-Data":signed()}:{}),
    ...(requested?{"X-Story-Composition":requested}:{})
  }});
  try{
    assert.equal((await request("homebedroom",composition,false)).status,401);
    assert.equal(reads,0);
    const composed=await request("homebedroom",composition);
    assert.equal(composed.status,200);
    assert.equal(composed.headers.get("X-City-Story-Composition"),composition);
    assert.equal(composed.headers.get("cache-control"),"no-store");
    assert.deepEqual(Buffer.from(await composed.arrayBuffer()),file.bytes);
    const pair=await request("homebedroom",sofiaArtemBedroom);
    assert.equal(pair.status,200);
    assert.equal(pair.headers.get("X-City-Story-Composition"),sofiaArtemBedroom);
    for(const [room,key] of [["homebedroom",null],["homebedroom","other"],["homehall",composition]]){
      const res=await request(room,key);
      assert.equal(res.status,200);
      assert.equal(res.headers.get("X-City-Story-Composition"),null);
    }
  }finally{s.closeAllConnections?.();await new Promise(r=>s.close(r));}
});

test("Sofia and Artem get their own bedroom photo only for the exact pair, even during overlapping requests",async()=>{
  const story={...raw,scene:"Локация: Спальня."};
  let members=[cityArtemId,citySofiaId], afterImage=null, active=id, requestedKey;
  const db=async(table,params)=>{
    if(table==="stories")return [story];
    if(table==="bot_city_positions")return [{world_id:worldId,location_id:"homebedroom"}];
    if(table==="story_characters"){
      assert.equal(params.story_id,"eq."+id);
      assert.equal(params.limit,requestedKey===sofiaArtemVladBedroom?"4":requestedKey===sofiaArtemBedroom?"3":"2");
      return members.map(character_id=>({story_id:id,character_id})).slice(0,Number(params.limit));
    }
    assert.equal(table,"city_story_compositions");
    assert.equal(params.composition_key,"eq."+requestedKey);
    assert.equal(params.world_id,"eq."+worldId);
    afterImage?.();
    return [{world_id:worldId,composition_key:requestedKey,data_base64:file.bytes.toString("base64")}];
  };
  const lookup=(key=sofiaArtemBedroom)=>{
    requestedKey=key;
    return readCityStoryStage({db,worldId,chatId:String(user),storyId:id,expectedLocationId:"homebedroom",
      requestedComposition:key,readActiveId:async()=>active,readBackdrop:async()=>file});
  };
  assert.deepEqual(await lookup(),{...file,composition:sofiaArtemBedroom});
  assert.deepEqual(await lookup("homebedroom-sofia-seated"),file);
  for(const cast of [[citySofiaId],[cityArtemId,"another"],[citySofiaId,citySofiaId],[cityArtemId,citySofiaId,"third"]]){
    members=cast;
    assert.deepEqual(await lookup(),file);
  }
  members=[citySofiaId,cityArtemId];
  afterImage=()=>{members.push("third");};
  assert.deepEqual(await lookup(),file);
  members=[citySofiaId,cityArtemId];afterImage=()=>{active="other";};
  assert.deepEqual(await lookup(),file);
  active=id;afterImage=null;
  members=[cityVladId,citySofiaId,cityArtemId];
  assert.deepEqual(await lookup(sofiaArtemVladBedroom),{...file,composition:sofiaArtemVladBedroom});
  assert.deepEqual(await lookup(sofiaArtemBedroom),file);
  members=[citySofiaId,cityArtemId,"another"];
  assert.deepEqual(await lookup(sofiaArtemVladBedroom),file);
  members=[cityVladId,citySofiaId,cityArtemId];
  afterImage=()=>{members.push("fourth");};
  assert.deepEqual(await lookup(sofiaArtemVladBedroom),file);
});
