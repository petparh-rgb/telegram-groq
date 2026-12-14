import test from "node:test";
import assert from "node:assert/strict";
import {createCityMiniHandler} from "../src/city-mini-server.js";

const handle=createCityMiniHandler({botToken:"test-key",allowedUsers:new Set([1]),webAccessEnabled:true,webOrigin:"https://city.example.com"});
function read(url,method="GET"){
 const out={};
 const req={url,headers:{},method};
 const res={writeHead(status,headers){Object.assign(out,{status,headers});},end(body){out.body=String(body??"");}};
 assert.equal(handle(req,res,new URL(url,"https://city.example.com").pathname),true);
 return out;
}
test("served Novolend shell is fingerprinted identically in Telegram and Safari",()=>{
 const ver=read("/city-app-version");
 assert.equal(ver.status,200);
 assert.equal(ver.headers["cache-control"],"no-store");
 const {build}=JSON.parse(ver.body);
 assert.match(build,/^[a-f0-9]{32}$/u);
 for(const path of ["/city-app","/city-web?v=fresh"]){
  const doc=read(path);
  assert.equal(doc.status,200);
  assert.equal(doc.headers["cache-control"],"no-store");
  assert.ok(doc.body.includes('name="city-ui-build" content="'+build+'"'));
  assert.ok(doc.body.includes('src="/city-app.js?v='+build+'"'));
  assert.ok(doc.body.includes('id="city-news-dialog"'));
  assert.ok(!doc.body.includes("__CITY_UI_BUILD__"));
 }
 assert.match(read("/city-app.js?v="+build).headers["cache-control"],/immutable/u);
 assert.equal(read("/city-app.js?v=old").headers["cache-control"],"no-store");
 assert.equal(read("/city-app-version","POST").status,405);
});
