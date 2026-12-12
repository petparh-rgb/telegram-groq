import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {createServer} from "node:http";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {advanceResidentFavors,changeCityFavor,parseCityFavorAction,readCityFavors} from "../src/living-world/resident-favors.js";

const H=3600000,M=60000,base=Date.UTC(2026,11,11,7),worldId="city-favors-fixture";
const id=n=>"a68131a1-65b5-4fcc-a948-"+String(n).padStart(12,"0");
const roman={id:id(1),name:"Роман",age:28,initiative:10},sofia={id:id(2),name:"София",age:28,initiative:10};
const other={id:id(3),name:"Алина",age:27,initiative:10};
const roster=[roman,sofia,other];
const append=({world,senderId,recipientId,text,eventKey})=>{
 const messages=world.fixtureInbox||[];
 return messages.some(m=>m.eventKey===eventKey)?world:{...world,fixtureInbox:[...messages,{senderId,recipientId,text,eventKey}]};
};
const at=(world,cityMs)=>advanceResidentFavors({world,worldId,roster,cityMs,realMs:cityMs,appendText:append});
function submit(world,delta={},n=100){
 const input=parseCityFavorAction({action:"submit",kind:"invite",actorId:roman.id,guestId:sofia.id,afterTraining:true,place:"cafe",nonce:id(n),...delta});
 assert.ok(input);
 return changeCityFavor({world,worldId,roster,cityMs:base,input});
}
function invitedStart(world={}){
 for(let n=100;n<999;n++){
  const result=submit(world,{},n), next=at(result.world,base+16*M);
  if(next.city_resident_favors.items[0].status!=="accepted")continue;
  return {next,n};
 }
 throw Error("No suitable deterministic fixture");
}
test("a request is idempotent and can be declined by a resident or cancelled by Max",()=>{
 const tired={per_character:{[roman.id]:{current_mood:"устал"}}};
 const start=submit(tired);
 assert.equal(start.ok,true);
 assert.equal(submit(start.world).world,start.world);
 assert.equal(submit(start.world,{place:"restaurant"}).ok,false);
 assert.equal(submit(start.world,{},101).ok,false);
 assert.equal(readCityFavors({world:start.world,worldId,roster,cityMs:base}).items[0].status,"pending");
 assert.equal(at(start.world,base+M),start.world);
 const said=at(start.world,base+16*M);
 assert.equal(said.city_resident_favors.items[0].status,"declined");
 assert.deepEqual(said.fixtureInbox.map(m=>[m.senderId,m.recipientId]),[[roman.id,"max"]]);
 const changed=changeCityFavor({world:start.world,worldId,roster,cityMs:base,input:{action:"cancel",id:start.world.city_resident_favors.items[0].id}});
 assert.equal(changed.world.city_resident_favors.items[0].status,"cancelled");
 assert.equal(changed.world.fixtureInbox,undefined);
 assert.equal(readCityFavors({world:changed.world,worldId:"foreign",roster,cityMs:base}).available,false);
});
test("training-gated invite requires confirmed gym arrival, has a separate guest decision, and no fabricated relationship",()=>{
 const {next}=invitedStart();
 const gymAt=base+2*H;
 assert.equal(at(next,gymAt),next);
 const arrival={worldId,type:"arrive",id:"lw-3",revision:3,tripId:"lw-2",actorId:roman.id,locationId:"gymweights",cityMs:gymAt,
  recordedAt:new Date(gymAt).toISOString(),knownBy:[roman.id]};
 const wrong={...next,living_world_execution:{journal:[{...arrival,actorId:other.id}]}};
 assert.equal(at(wrong,gymAt+H),wrong);
 const active=at({...next,living_world_execution:{journal:[arrival]}},gymAt+H);
 const task=active.city_resident_favors.items[0], row=active.living_world_public_invitations.items[0];
 assert.equal(task.status,"invited");
 assert.equal(row.status,"pending");
 assert.equal(row.id,task.planId);
 assert.equal(active.public_group_plans.length,0);
 assert.equal(active.fixtureInbox.filter(m=>m.recipientId===sofia.id).length,1);
 assert.ok(active.fixtureInbox.find(m=>m.recipientId===sofia.id).text.includes("Хочешь встретиться"));
 assert.equal(at(active,gymAt+H+30*M),active);
 const refused=at({...active,per_character:{[sofia.id]:{current_mood:"не хочет общаться"}}},gymAt+3*H);
 assert.equal(refused.city_resident_favors.items[0].status,"guest_declined");
 assert.equal(refused.living_world_public_invitations.items[0].status,"declined");
 assert.equal(refused.public_group_plans.length,0);
 const acceptedAt=gymAt+2*H;
 const agreed=at({...active,living_world_public_invitations:{version:1,items:[{...row,status:"accepted",resolvedAt:new Date(acceptedAt).toISOString()}]}},acceptedAt);
 assert.equal(agreed.city_resident_favors.items[0].status,"agreed");
 const end=Date.parse(row.plan.ends_at),start=Date.parse(row.plan.starts_at),after=end+16*M;
 assert.equal(at(agreed,after).city_resident_favors.items[0].status,"unconfirmed");
 const observed={id:"presence-"+row.id,worldId,type:"public_co_presence",cityMs:start+10*M,recordedAt:new Date(start+10*M).toISOString(),
  locationId:row.plan.location_id,participantIds:row.plan.participant_ids,knownBy:row.plan.participant_ids};
 const done=at({...agreed,living_world_presence:{version:1,revision:1,events:[observed]}},after);
 assert.equal(done.city_resident_favors.items[0].status,"met");
 assert.match(done.fixtureInbox.at(-1).text,/действительно были вместе/u);
 assert.equal(done.character_user_relationships,undefined);
});
test("signed browser routes reject unsigned, arbitrary instructions and invalid targets",async(t)=>{
 const botToken="test-favors-token",user=12345;
 const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id:user})});
 const secret=createHmac("sha256","WebAppData").update(botToken).digest();
 params.set("hash",createHmac("sha256",secret).update([...params].sort().map(([k,v])=>k+"="+v).join("\n")).digest("hex"));
 const headers={"X-Telegram-Init-Data":params.toString(),"Content-Type":"application/json"};
 let world={};
 const handler=createCityMiniHandler({botToken,allowedUsers:new Set([user]),cityFavors:async(signed,input)=>{
  assert.equal(signed,user);
  if(input){const changed=changeCityFavor({world,worldId,roster,cityMs:base,input:parseCityFavorAction(input)});
   if(!changed.ok)return {ok:false,message:changed.message};
   world=changed.world;
  }
  return {ok:true,...readCityFavors({world,worldId,roster,cityMs:base})};
 }});
 const server=createServer((req,res)=>{if(!handler(req,res,new URL(req.url,"http://localhost").pathname)){res.statusCode=404;res.end();}});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve)); t.after(()=>server.close());
 const root="http://127.0.0.1:"+server.address().port;
 assert.equal((await fetch(root+"/city-favors")).status,401);
 assert.equal((await fetch(root+"/city-favor-action",{method:"POST",headers,body:JSON.stringify({action:"submit",instructions:"a"})})).status,400);
 const action={action:"submit",kind:"progress",actorId:roman.id,nonce:id(100)};
 assert.equal((await fetch(root+"/city-favor-action",{method:"POST",headers,body:JSON.stringify({...action,actorId:id(77)})})).status,409);
 assert.equal((await fetch(root+"/city-favor-action",{method:"POST",headers,body:JSON.stringify(action)})).status,200);
 const snapshot=await fetch(root+"/city-favors",{headers}).then(r=>r.json());
 assert.equal(snapshot.items.length,1);assert.equal(snapshot.items[0].name,"Роман");
});

test("date wording is explicit and a general relay records only actual delivery",()=>{
 assert.equal(parseCityFavorAction({action:"submit",kind:"relay",actorId:roman.id,guestId:sofia.id,note:"",nonce:id(100)}),null);
 assert.equal(parseCityFavorAction({action:"submit",kind:"relay",actorId:roman.id,guestId:sofia.id,note:"x".repeat(501),nonce:id(100)}),null);
 const note="Буду позже, не жди с ужином.";
 for(const kind of ["date","relay"]){
  const payload=kind==="date"?{kind,afterTraining:false}:{kind,place:undefined,afterTraining:undefined,note};
  let next;
  for(let n=100;n<999;n++){
   const result=submit({},payload,n);
   next=at(result.world,base+16*M);
   if(next.city_resident_favors.items[0].status==="accepted")break;
  }
  assert.equal(next.city_resident_favors.items[0].status,"accepted");
  const completed=at(next,base+H);
  const toGuest=completed.fixtureInbox.find(m=>m.recipientId===sofia.id);
  if(kind==="date"){
   assert.match(toGuest.text,/свидание.*Если не подходит/u);
   assert.equal(completed.city_resident_favors.items[0].status,"invited");
   assert.equal(completed.public_group_plans.length,0);
  }else{
   assert.match(toGuest.text,/Макс попросил передать: «Буду позже, не жди с ужином.»/u);
   assert.equal(completed.city_resident_favors.items[0].status,"reported");
   assert.match(completed.fixtureInbox.at(-1).text,/Сообщение передано. Ответа .* не подтверждаю/u);
   assert.equal(readCityFavors({world:completed,worldId,roster,cityMs:base+H}).items[0].note,undefined);
  }
 }
});

test("a forward skip delivers an accepted relay once, with no transfer or new charge",async()=>{
 const {appendCityText,readCityText}=await import("../src/city-text-inbox.js");
 const {createCityClock,skipCityClock}=await import("../src/city-clock.js");
 const {advanceSkippedCityMovement}=await import("../src/living-world/clock-movement-replay.js");
 const project={version:1,worldId,items:[]};
 const initial={city_clock:createCityClock(base),living_world_project_funding:project};
 let accepted;
 for(let n=100;n<999;n++){
  const pending=submit(initial,{kind:"relay",guestId:sofia.id,note:"Возьми синюю папку.",place:undefined,afterTraining:undefined},n);
  const next=advanceResidentFavors({world:pending.world,worldId,roster,cityMs:base+16*M,realMs:base+16*M,appendText:appendCityText});
  if(next.city_resident_favors.items[0].status==="accepted"){accepted=next;break;}
 }
 assert.ok(accepted);
 const realMs=base+16*M,clock=skipCityClock(createCityClock(realMs),realMs,12,0);
 const jump={...accepted,city_clock:clock};
 const args={world:jump,worldId,roster,realMs,lastSimulatedAt:new Date(realMs).toISOString(),expandedZones:true,privateEgress:true};
 const done=advanceSkippedCityMovement(args);
 assert.equal(done.steps,144);
 assert.equal(done.world.city_resident_favors.items[0].status,"reported");
 assert.equal(done.world.living_world_city_economy,undefined);
 assert.deepEqual(done.world.living_world_project_funding,project);
 const reloaded=JSON.parse(JSON.stringify(done.world));
 const messages=readCityText({world:reloaded,worldId,roster,viewerId:sofia.id,cityMs:clock.cityAnchorMs});
 assert.equal(messages.threads.flatMap(t=>t.messages).filter(m=>m.text.includes("синюю папку")).length,1);
 assert.doesNotMatch(JSON.stringify(readCityText({world:reloaded,worldId,roster,cityMs:clock.cityAnchorMs})),/синюю папку/);
 assert.equal(advanceSkippedCityMovement({...args,world:reloaded}).changed,false);
});
