import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";

test("production entry point becomes ready with no Telegram token or live Telegram API", {timeout:20_000}, async () => {
  const mockDb=createServer((req,res)=>{
    const lock=req.url.includes("/rpc/acquire_bot_chat_lock")||req.url.includes("/rpc/release_bot_chat_lock");
    req.resume();
    res.writeHead(200,{"content-type":"application/json"});
    res.end(lock?"true":"[]");
  }).listen(0,"127.0.0.1");
  await once(mockDb,"listening");
  const probe=createServer().listen(0,"127.0.0.1");
  await once(probe,"listening");
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const proof="r".repeat(43), origin="https://city.example.test";
  const preload = "data:text/javascript," + encodeURIComponent(`
    const realFetch=globalThis.fetch;
    globalThis.fetch=(input,init)=>{
      const url=new URL(String(input));
      if(url.origin!=="https://supabase.example.test")throw new Error("Unexpected external fetch");
      return realFetch("http://127.0.0.1:${mockDb.address().port}"+url.pathname+url.search,init);
    };
  `);
  const child=spawn(process.execPath,["--import",preload,"src/bot.js"],{
    env:{PATH:process.env.PATH,PORT:String(port),CITY_WEB_STANDALONE:"true",CITY_WEB_ENABLED:"true",
      CITY_WEB_ORIGIN:origin,CITY_WEB_SESSION_SECRET:createHash("sha256").update("test independent signing key").digest("base64url"),
      CITY_WEB_DIRECT_ACCESS_HASH:createHash("sha256").update(proof).digest("base64url"),
      SUPABASE_URL:"https://supabase.example.test",SUPABASE_SECRET_KEY:"synthetic",
      GROQ_API_KEY:"synthetic",SHARED_WORLD_SCOPE_ENABLED:"true"},
    stdio:["ignore","pipe","pipe"]
  });
  let log="";
  child.stdout.on("data",s=>log+=s);
  child.stderr.on("data",s=>log+=s);
  const base="http://127.0.0.1:"+port;
  try {
    let ready=false;
    for(let i=0;i<100;i++){
      if(child.exitCode!==null)break;
      try{ready=(await fetch(base+"/readyz")).ok;}catch{}
      if(ready)break;
      await delay(100);
    }
    assert.ok(ready,log.slice(-3000));
    assert.match(log,/City singleton lease acquired; standalone web runtime/);
    assert.doesNotMatch(log,/Telegram polling failed/);
    assert.equal((await fetch(base+"/city-web")).status,200);
    assert.equal((await fetch(base+"/city-api")).status,401);
    const exchange=await fetch(base+"/city-web-exchange",{method:"POST",
      headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({proof})});
    assert.equal(exchange.status,200);
    assert.ok(exchange.headers.get("set-cookie"));
    assert.equal((await fetch(base+"/city-web-session",{headers:{Cookie:exchange.headers.get("set-cookie").split(";")[0]}})).status,200);
  } finally {
    if(child.exitCode===null){
      const ended=once(child,"exit");child.kill("SIGTERM");
      await Promise.race([ended,delay(2000)]);if(child.exitCode===null)child.kill("SIGKILL");
    }
    mockDb.closeAllConnections();
    await new Promise(resolve=>mockDb.close(resolve));
  }
});
