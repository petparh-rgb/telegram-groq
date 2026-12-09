import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {resolveCityStoryStage,readCityStoryLocation,readCityStoryStage} from "../src/city-story-stage.js";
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
    return [{world_id:rowWorld,location_id:locationId}];
  };
  const lookup=(active=true,story=raw)=>readCityStoryLocation({db,worldId,chatId:String(user),story,active});
  const get=(expectedLocationId)=>readCityStoryStage({db,worldId,chatId:String(user),storyId:id,expectedLocationId,
    readActiveId:async()=>activeId,readBackdrop:async(world,room)=>{
      assert.equal(world,worldId);assert.equal(room,locationId);reads++;afterRead?.();return file;
    }});
  assert.equal((await lookup())?.id,"homebedroom");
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
