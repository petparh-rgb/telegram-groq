import {projectInvitationMessages,resolveCityTextAction} from "../../src/city-text-actions.js";
import {readCityText,sendCityText} from "../../src/city-text-inbox.js";
import {createHmac,randomBytes} from "node:crypto";
import {once} from "node:events";
import {cityView} from "../../src/city-navigation.js";
import {createCityMiniHandler} from "../../src/city-mini-server.js";
import {createHealthServer} from "../../src/health-server.js";
import {cityInvitationVenues,proposeCityPlayerInvitation,projectCityPlayerInvitations} from "../../src/city-player-invitations.js";

const token=randomBytes(24).toString("hex"),user=123;
const sofia="12345678-1234-1234-1234-123456789abc",anna="22345678-1234-1234-1234-123456789abc";
const cityMs=Date.parse("2026-12-12T18:00:00Z");
const roster=[{id:sofia,name:"София",age:29,initiative:10},{id:anna,name:"Анна",age:30,initiative:7}];
const relations=[{character_id:sofia,trust:75,affection:80}];
let world={},calls=[];
const args=()=>({world,worldId:"invitation-fixture-world",roster,relations,cityMs});
world.city_player_invitations=proposeCityPlayerInvitation(args()).ledger;
const handler=createCityMiniHandler({
 botToken:token,allowedUsers:new Set([user]),
 loadState:async()=>({view:cityView({location_id:"residential"},new Date(cityMs)),paused:false,visitors:[],cityNow:new Date(cityMs),
  characters:roster.map(c=>({name:c.name,characterId:c.id,invitationVenues:cityInvitationVenues(c)})),playerInvitations:projectCityPlayerInvitations(world,roster,cityMs)}),
 playerInvitationAction:async()=>({ok:false,message:"Use text for appointment decisions"}),
 cityText:async(_,payload)=>{
  world=projectInvitationMessages(args());
  if(payload){
   const sent=sendCityText({...args(),payload,resolveReply:p=>resolveCityTextAction({...args(),payload:p,requireReplyTarget:true})});
   if(!sent)return null;
   if(!sent.duplicate)calls.push(payload);
   world=sent.world;
  }
  return readCityText(args());
 },
});
const server=createHealthServer(()=>({ready:true}),(request,response,path)=>{
 if(path==="/fixture-state"&&request.headers["x-fixture-token"]===token){
  response.writeHead(200,{"content-type":"application/json"});
  response.end(JSON.stringify({calls,world}));return true;
 }
 return handler(request,response,path);
});
server.listen(0,"127.0.0.1");await once(server,"listening");
const signed=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:"test",user:JSON.stringify({id:user})});
const secret=createHmac("sha256","WebAppData").update(token).digest();
signed.set("hash",createHmac("sha256",secret).update([...signed].map(([key,value])=>key+"="+value).join("\n")).digest("hex"));
console.log(JSON.stringify({url:"http://127.0.0.1:"+server.address().port,signed:signed.toString(),token}));
