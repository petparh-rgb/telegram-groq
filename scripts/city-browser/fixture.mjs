import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer as createHttpsServer } from "node:https";
import { createCityNavigation, cityView } from "../../src/city-navigation.js";
import { cityCharacterCutout } from "../../src/city-character-cutouts.js";
import { createCityMiniHandler } from "../../src/city-mini-server.js";
import { createHealthServer } from "../../src/health-server.js";

const token=randomBytes(24).toString("hex");
const user=123;
const sofia="12345678-1234-1234-1234-123456789abc";
const anna="22345678-1234-1234-1234-123456789abc";
const art="52345678-1234-1234-1234-123456789abc";
const extra="62345678-1234-1234-1234-123456789abc";
const groupStory="72345678-1234-1234-1234-123456789abc";
const storyId="32345678-1234-1234-1234-123456789abc";
const world="synthetic-world";
const loanIllustration=readFileSync(new URL("../../data/city-venues/cityhall.webp",import.meta.url));
let location=process.env.CITY_GYM_FIXTURE==="1"?(process.env.CITY_GYM_FIXTURE_PLACE||"gym"):"residential",phase="initial",opened=false,meetCount=0;
const newResidentId="42345678-1234-1234-1234-123456789abc";
let resident=null;
const moves=[];
const now=()=>new Date(phase==="club_closed"?"2026-12-09T12:00:00Z":"2026-12-09T23:15:00Z");
const getVisitors=()=>{
  if(process.env.CITY_GYM_FIXTURE==="1")return ["gym","restaurant"].includes(location) ? [
    {characterId:sofia,name:"София",locationId:location,presenceSource:"observed",activity:"Тренируется"},
    {characterId:anna,name:"Анна",locationId:location,presenceSource:"schedule",activity:"По расписанию"},
  ]:[];
  if(location!=="bank"||opened)return [];
  return phase==="first"
    ? [{characterId:sofia,name:"София",locationId:location,presenceSource:"observed",activity:"По делам"},
       {characterId:anna,name:"Анна",locationId:location,presenceSource:"schedule",activity:"По расписанию"}]
    : ["second","together","reject_meet"].includes(phase)
      ? [{characterId:anna,name:"Анна",locationId:location,presenceSource:"observed",activity:"На месте"},
         ...(["together","reject_meet"].includes(phase)?[{characterId:sofia,name:"София",locationId:location,presenceSource:"observed",activity:"По делам"}]:[])]
      : [];
};
const nav=createCityNavigation({
  resolveWorldId:async()=>world,runExclusive:async(_,action)=>action(),cityNow:async()=>now(),
  db:async(_table,_query,method,record)=>{
    if(method==="POST"){location=record.location_id;moves.push(location);}
    return [{world_id:world,location_id:location}];
  },
});
const loadState=async()=>({view:cityView({location_id:location},now()),cityNow:now(),paused:opened,storyActive:opened,visitors:getVisitors(),characters:[{name:"София",characterId:sofia},{name:"Анна",characterId:anna},...(resident?[resident]:[])]});
const miniOptions={
  botToken:token,allowedUsers:new Set([user]),loadState,
  hasCharacterCutout:id=>webFixture&&[sofia,anna,art].includes(id),
  loadCharacterCutout:async(chatId,id)=>webFixture&&chatId===user&&[sofia,anna,art].includes(id)?(cityCharacterCutout("a68131a1-65b5-4fcc-a948-6ac7bc136c70")??{
    bytes:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAen63NgAAAAASUVORK5CYII=","base64"),contentType:"image/png",
  }):null,
  createResident:async(chatId,payload)=>{
    if(chatId!==user)return {error:"unavailable"};
    if(resident)return {error:"duplicate_name"};
    resident={characterId:newResidentId,name:payload.name,
      profile:{age:payload.age,profession:payload.profession,personality:payload.personality},
      locationId:payload.locationId};
    return {characterId:newResidentId,name:resident.name};
  },
  moveState:async(chatId,from,to,{stepOnly})=>{
    if(!stepOnly)throw new Error("The browser didn't request a real adjacent step");
    const view=phase==="reject"?{...cityView({location_id:location},now()),moved:false}:await nav.move(chatId,to,{directFrom:from,stepOnly});
    return {...await loadState(),view};
  },
  visualService:{backdrop:async(chatId,id)=>chatId===user&&id===location&&id==="center"?{bytes:loanIllustration,contentType:"image/webp"}:null},
  meetState:async(_id,loc,character)=>{
    if(phase==="reject_meet"||loc!==location||!getVisitors().some(p=>p.characterId===character&&p.presenceSource==="observed"))return {opened:false};
    meetCount++;opened=true;return {opened:true,storyId,message:"Встреча открыта"};
  },
  loadStories:async()=>webFixture?[{id:groupStory,title:"Вечер без Софии",active:false}]:(opened?[{id:storyId,title:"Тестовая встреча",active:true}]:[]),
  loadStoryTranscript:async(_,id)=>id===groupStory&&webFixture?{
    id,title:"Вечер без Софии",scene:"Локация: Ресторан.",active:false,messages:[],
    participants:[{characterId:anna,name:"Анна"},{characterId:art,name:"Артём"},
      {characterId:newResidentId,name:"Тестовый житель"},{characterId:extra,name:"Алина"}],
  }:({id:storyId,title:"Тестовая встреча",active:true,messages:[],participants:[{characterId:anna,name:"Анна"}]}),
  loadStoryBackdrop:async(u,id)=>webFixture&&u===user&&id===groupStory?{bytes:loanIllustration,contentType:"image/webp"}:null,
};
let handler;
const handle=(request,response,path)=>{
  if(path==="/fixture-state"&&request.headers["x-fixture-token"]===token){
    if(request.method==="POST"){
      const next=request.headers["x-fixture-phase"];
      if(!["initial","first","second","together","reject_meet","reject","club_closed"].includes(next)){response.writeHead(400);response.end();return true;}
      phase=next;
    }
    response.writeHead(200,{"content-type":"application/json"});
    response.end(JSON.stringify({location,moves,meetCount}));return true;
  }
  return handler(request,response,path);
};
const webFixture=process.env.CITY_WEB_FIXTURE==="1";
const server=webFixture?createHttpsServer({
  key:readFileSync(process.env.CITY_FIXTURE_KEY),cert:readFileSync(process.env.CITY_FIXTURE_CERT),
},(request,response)=>{
  const path=String(request.url||"").split("?",1)[0];
  if(!handle(request,response,path)){response.writeHead(404);response.end();}
}):createHealthServer(()=>({ready:true}),handle);
server.listen(0,"127.0.0.1");await once(server,"listening");
const url=(webFixture?"https":"http")+"://127.0.0.1:"+server.address().port;
handler=createCityMiniHandler({...miniOptions,webAccessEnabled:webFixture,webOrigin:webFixture?url:null});
const signed=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"city-test",user:JSON.stringify({id:user})});
const mac=createHmac("sha256","WebAppData").update(token).digest();
signed.set("hash",createHmac("sha256",mac).update([...signed].map(([key,value])=>key+"="+value).join("\n")).digest("hex"));
console.log(JSON.stringify({url,signed:signed.toString(),token}));
