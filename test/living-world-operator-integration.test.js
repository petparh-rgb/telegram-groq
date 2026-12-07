import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {Script} from "node:vm";
import {createOperatorReadHandler,parseOperatorAdmins} from "../src/living-world/operator-http.js";
import {recordOperatorMovement,recordOperatorPlanning,recordOperatorGenerationFailure} from "../src/living-world/operator-capture.js";
import {cityMiniHtml,cityMiniScript} from "../src/city-mini-page.js";
const now=Date.parse("2026-12-07T08:30:00Z");
const token="test-token";
const users=new Set([100,200]);
function sign(id){
 const p=new URLSearchParams({auth_date:String(now/1000),user:JSON.stringify({id})});
 const data=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+"="+v).join("\n");
 const secret=createHmac("sha256","WebAppData").update(token).digest();
 p.set("hash",createHmac("sha256",secret).update(data).digest("hex"));return p.toString();
}
function request(handler,{id=100,method="GET",init=sign(id),path="/city-world-control"}={}){
 return new Promise(resolve=>{
  let status,headers;
  const res={writeHead(s,h){status=s;headers=h;},end(v){resolve({status,headers,body:JSON.parse(v)});}};
  const matched=handler({method,headers:{"x-telegram-init-data":init}},res,path);
  if(!matched)resolve({matched:false});
 });
}
const snapshot={worldId:"w1",world:{secret:"DO_NOT_RETURN",per_character:{a:{public_location_id:"cafe",public_location_at:new Date(now-1000).toISOString(),private_memory:"DO_NOT_RETURN"}}},roster:[{id:"a",name:"Житель",age:30}],occupiedIds:[],realMs:now,cityMs:now,lastSimulatedAt:null,paused:false,planningEnabled:true,executionEnabled:true};
test("operator admin config fails closed and cannot expand the existing allowed account set",()=>{
 assert.deepEqual([...parseOperatorAdmins("100",users)],[100]);
 assert.equal(parseOperatorAdmins("100,999",users).size,0);
 assert.equal(parseOperatorAdmins("",users).size,0);
});
test("disabled, invalid, non-admin and wrong-method requests do not read world state",async()=>{
 let loads=0;const options={botToken:token,allowedUsers:users,admins:new Set([100]),now:()=>now,isReady:()=>true,loadSnapshot:()=>{loads++;return snapshot;}};
 assert.equal((await request(createOperatorReadHandler(options))).status,404);
 const handler=createOperatorReadHandler({...options,enabled:true});
 assert.equal((await request(handler,{init:"bad"})).status,401);
 assert.equal((await request(handler,{id:200})).status,403);
 assert.equal((await request(handler,{method:"POST"})).status,405);
 assert.equal(loads,0);
});
test("authorized GET returns scoped projection and telemetry but not raw world state",async()=>{
 let loads=0;const before=structuredClone(snapshot);
 const h=createOperatorReadHandler({botToken:token,allowedUsers:users,admins:new Set([100]),enabled:true,now:()=>now,isReady:()=>true,loadSnapshot:id=>{assert.equal(id,100);loads++;return snapshot;}});
 const result=await request(h);
 assert.equal(result.status,200);assert.equal(result.headers["cache-control"],"no-store");
 assert.equal(result.body.residents[0].locationId,"cafe");
 assert.ok(!JSON.stringify(result.body).includes("DO_NOT_RETURN"));
 assert.equal(loads,1);assert.deepEqual(snapshot,before);
});
test("telemetry capture uses only new committed movement records and is opt-in",()=>{
 const event={id:"lw-1",worldId:"w1",revision:1,actorId:"a",knownBy:["a"],type:"depart",cityMs:now,recordedAt:new Date(now).toISOString(),reason:"PRIVATE"};
 const world={living_world_execution:{revision:1,journal:[event]}};
 assert.equal(recordOperatorMovement({worldId:"w1",previous:{},world,realMs:now}),world);
 const recorded=recordOperatorMovement({worldId:"w1",previous:{},world,realMs:now,enabled:true});
 assert.equal(recorded.living_world_operator_telemetry.events.length,2);
 assert.equal(recorded.living_world_operator_telemetry.events[0].code,"depart");
 assert.ok(!JSON.stringify(recorded.living_world_operator_telemetry).includes("PRIVATE"));
 assert.equal(recordOperatorMovement({worldId:"w1",previous:world,world:recorded,realMs:now,enabled:true}),recorded);
});
test("generation failure records only a fixed code; later checkpoint keeps the error",()=>{
 const world=recordOperatorGenerationFailure({worldId:"w1",world:{},realMs:now,error:{status:429,message:"PRIVATE"},enabled:true});
 assert.equal(world.living_world_operator_telemetry.events[0].code,"rate_limited");
 assert.ok(!JSON.stringify(world).includes("PRIVATE"));
 const later=recordOperatorPlanning({worldId:"w1",world,realMs:now+1,lastSimulatedAt:null,enabled:true});
 assert.equal(later.living_world_operator_telemetry.events.length,2);
 assert.equal(later.living_world_operator_telemetry.events[1].code,"success");
});
test("Mini App operator dialog has a hidden entry and a syntactically valid client script",()=>{
 assert.match(cityMiniHtml,/id="open-operator"[^>]*hidden/);
 assert.match(cityMiniHtml,/id="operator-dialog"/);
 assert.doesNotThrow(()=>new Script(cityMiniScript));
 assert.match(cityMiniScript,/fetch\("\/city-world-control"/);
});

test("repeated authorized reads are rate limited even after the first request finishes",async()=>{
 let clock=now,loads=0;
 const handler=createOperatorReadHandler({botToken:token,allowedUsers:users,admins:new Set([100]),enabled:true,now:()=>clock,isReady:()=>true,loadSnapshot:()=>{loads++;return snapshot;}});
 assert.equal((await request(handler)).status,200);
 await new Promise(resolve=>setImmediate(resolve));
 const limited=await request(handler);
 assert.equal(limited.status,429);assert.equal(limited.headers["retry-after"],"5");
 assert.equal(loads,1);
 clock+=5000;
 assert.equal((await request(handler)).status,200);
 assert.equal(loads,2);
});
