import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {once} from "node:events";
import {resolveCityStoryStage,readCityStoryStage} from "../src/city-story-stage.js";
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
test("story backdrop is verified against the world, chat, roster and unchanged story after image I/O",async()=>{
  let found=raw,member={story_id:id,character_id:citySofiaId},reads=0,afterRead;
  const db=async(table,params)=>{
    if(table==="stories"){
      assert.equal(params.id,"eq."+id);assert.equal(params.world_id,"eq."+worldId);assert.equal(params.chat_id,"eq."+user);
      return found?[found]:[];
    }
    assert.equal(params.character_id,"eq."+citySofiaId);
    return member?[member]:[];
  };
  const fetchStage=()=>readCityStoryStage({db,worldId,chatId:String(user),storyId:id,readBackdrop:async(world,place)=>{
    reads++;assert.equal(world,worldId);assert.equal(place,"homehall");afterRead?.();return file;
  }});
  assert.deepEqual(await fetchStage(),file);
  found={...raw,world_id:"elsewhere"};assert.equal(await fetchStage(),null);
  found=raw;member=null;assert.equal(await fetchStage(),null);
  member={story_id:id,character_id:citySofiaId};afterRead=()=>{found={...raw,scene:"Локация: Ресторан."};};
  assert.equal(await fetchStage(),null);assert.equal(reads,2);
});
test("the scene image is private, with a setting marker only for a story that includes Sofia",async()=>{
  let reads=0,participants=[{characterId:citySofiaId,name:"София"}];
  const h=createCityMiniHandler({botToken:token,allowedUsers:new Set([user]),loadStoryBackdrop:async(u,s)=>{
    assert.equal(u,user);assert.equal(s,id);reads++;return file;
  },loadStoryTranscript:async()=>({...raw,participants,messages:[],active:true})});
  const s=createHealthServer(()=>({ready:true}),h);
  s.listen(0,"127.0.0.1");await once(s,"listening");
  const url="http://127.0.0.1:"+s.address().port;
  const auth={"X-Telegram-Init-Data":signed(),"X-Story-Id":id};
  try{
    assert.equal((await fetch(url+"/city-story-backdrop",{headers:{"X-Story-Id":id}})).status,401);
    assert.equal((await fetch(url+"/city-story-backdrop",{headers:{...auth,"X-Story-Id":"other"}})).status,400);
    assert.equal(reads,0);
    const backdrop=await fetch(url+"/city-story-backdrop",{headers:auth});
    assert.equal(backdrop.status,200);assert.equal(backdrop.headers.get("cache-control"),"no-store");
    assert.deepEqual(Buffer.from(await backdrop.arrayBuffer()),file.bytes);
    const get=async()=>await (await fetch(url+"/city-story-transcript",{headers:auth})).json();
    assert.equal((await get()).stage.id,"homehall");
    participants=[];assert.equal((await get()).stage,undefined);
    assert.equal(reads,1);
  }finally{s.closeAllConnections?.();await new Promise(r=>s.close(r));}
});
