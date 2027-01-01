import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { Readable } from "node:stream";
import { createCityMiniHandler } from "../src/city-mini-server.js";
import {
  createCityWebAuth, readCityWebProof, CITY_WEB_COOKIE, CITY_WEB_PAIR_TTL_MS, CITY_WEB_SESSION_TTL_SECONDS,
} from "../src/city-web-auth.js";

const token = "synthetic-token";
const origin = "https://city.example.test";
const allowedUsers = new Set([123, 456]);
const createAuth = options => createCityWebAuth({ enabled: true, origin, botToken: token, allowedUsers, ...options });
const value = cookie => cookie.split(";")[0];
const proofOf = link => new URL(link.path, origin).hash.slice("#pair=".length);

function signedTelegram(user = 123) {
  const values = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: "city-web-test",
    user: JSON.stringify({ id: user }) });
  const key = createHmac("sha256", "WebAppData").update(token).digest();
  values.set("hash", createHmac("sha256", key).update([...values].map(([key, val]) => key + "=" + val).join("\n")).digest("hex"));
  return values.toString();
}

function responseBody(request, response, handle) {
  if (!handle(request, response, new URL(request.url, origin).pathname)) {
    response.writeHead(404);
    response.end();
  }
}

async function serve(handler, exercise) {
  const server = createServer((request, response) => responseBody(request, response, handler)).listen(0, "127.0.0.1");
  await once(server, "listening");
  try { await exercise("http://127.0.0.1:" + server.address().port); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test("feature requires a clean configured HTTPS origin", () => {
  for (const invalid of [undefined, "", "http://city.test", "https://u@city.test", "https://city.test/path", "https://city.test?x"]) {
    assert.equal(createAuth({ origin: invalid }), null);
  }
  assert.equal(createAuth({ enabled: false }), null);
  assert.ok(createAuth({ origin: origin + "/" }));
});

test("pair links are random, bounded, scoped, one-shot and short-lived", () => {
  let now = 0;
  const auth = createAuth({ now: () => now, pairLimit: 2 });
  assert.equal(auth.issue(789), null);
  const a = auth.issue(123);
  const b = auth.issue(456);
  assert.notEqual(a.path, b.path);
  assert.match(a.path, /^\/city-web#pair=[A-Za-z0-9_-]{43}$/);
  assert.equal(a.expiresIn, 300);
  assert.equal(auth.issue(123), null);
  const cookie = auth.exchange(proofOf(a));
  assert.equal(auth.exchange(proofOf(a)), null);
  assert.equal(auth.identify(value(cookie)), 123);
  now = CITY_WEB_PAIR_TTL_MS;
  assert.equal(auth.exchange(proofOf(b)), null);
  assert.ok(auth.issue(456));
});

test("private direct code grants only the configured allowed player and is reusable, never a request-selected identity", () => {
  const proof = "r".repeat(43);
  const directAccessHash = createHash("sha256").update(proof).digest("base64url");
  const grants = new Set([123, 456]);
  const auth = createAuth({ directAccessHash, directUserId: 123, allowedUsers: grants });
  assert.equal(auth.exchange("z".repeat(43)), null);
  const cookie = value(auth.exchange(proof));
  assert.equal(auth.identify(cookie), 123);
  assert.equal(auth.identify(value(auth.exchange(proof))), 123);
  assert.equal(createAuth({directAccessHash, directUserId:789}).exchange(proof), null);
  assert.equal(createAuth({directAccessHash:"bad", directUserId:123}).exchange(proof), null);
  assert.equal(createAuth({directUserId:123}).exchange(proof), null);
  grants.delete(123);
  assert.equal(auth.exchange(proof), null);
  assert.equal(auth.identify(cookie), null);
});

test("web exchange accepts a private direct code without Telegram and keeps unauthenticated city API closed", async () => {
  const proof = "r".repeat(43);
  const directAccessHash = createHash("sha256").update(proof).digest("base64url");
  const visits = [];
  const handler = createCityMiniHandler({webAccessEnabled:true,webOrigin:origin,botToken:token,allowedUsers,
    directAccessHash,directUserId:123,loadState:async id => {
      visits.push(id);
      return {view:{location:{id:"center",links:[]}},visitors:[]};
    }});
  await serve(handler, async url => {
    const headers = {Origin:origin,"Sec-Fetch-Site":"same-origin","Content-Type":"application/json"};
    const exchange = (code, h=headers) => fetch(url+"/city-web-exchange",{method:"POST",headers:h,body:JSON.stringify({proof:code})});
    assert.equal((await fetch(url+"/city-api")).status,401);
    assert.equal((await exchange(proof,{...headers,Origin:"https://other.example.test"})).status,403);
    assert.equal((await exchange("z".repeat(43))).status,401);
    const result = await exchange(proof);
    assert.equal(result.status,200);
    const cookie = value(result.headers.get("set-cookie"));
    assert.equal((await fetch(url+"/city-web-session",{headers:{Cookie:cookie}})).status,200);
    assert.equal((await fetch(url+"/city-api",{headers:{Cookie:cookie}})).status,200);
    assert.deepEqual(visits,[123]);
  });
});

test("web sessions reject tampering, duplicate cookies, expired or revoked subjects and other origin audiences", () => {
  let now = 10_000_000;
  const grants = new Set([123]);
  const auth = createAuth({ now: () => now, allowedUsers: grants });
  const cookie = value(auth.exchange(proofOf(auth.issue(123))));
  assert.equal(auth.identify("other=x; " + cookie), 123);
  assert.equal(auth.identify(cookie + "; " + cookie), null);
  assert.equal(auth.identify(cookie.replace("123.", "456.")), null);
  const dot = cookie.lastIndexOf(".") + 1;
  assert.equal(auth.identify(cookie.slice(0, dot) + (cookie[dot] === "A" ? "B" : "A") + cookie.slice(dot + 1)), null);
  assert.equal(createAuth({ origin: "https://other.example.test", now: () => now, allowedUsers: grants }).identify(cookie), null);
  grants.delete(123);
  assert.equal(auth.identify(cookie), null);
  grants.add(123);
  now += CITY_WEB_SESSION_TTL_SECONDS * 1000;
  assert.equal(auth.identify(cookie), null);
});

test("proof JSON enforces its header, key and size limits", async () => {
  const proof = "x".repeat(43);
  const req = (chunks, headers = { "content-type": "application/json" }) => Object.assign(Readable.from(chunks.map(x => Buffer.from(x))), { headers });
  assert.deepEqual(await readCityWebProof(req([JSON.stringify({ proof })])), { status: 200, proof });
  assert.deepEqual(await readCityWebProof(req([JSON.stringify({ proof, a: 1 })])), { status: 400 });
  assert.deepEqual(await readCityWebProof(req(["{}"], {})), { status: 415 });
  assert.deepEqual(await readCityWebProof(req([" ", "x".repeat(290)])), { status: 413 });
});

test("web routes leave the existing Telegram City intact and use only the authorized cookie identity", async () => {
  const visits = [];
  let moves = 0;
  let ready = true;
  const fixture = id => ({ view: { location: { id: "center", links: ["cafe"] } }, visitors: [], cityNow: new Date(), tag: id });
  const handler = createCityMiniHandler({
    botToken: token, allowedUsers, webAccessEnabled: true, webOrigin: origin, isReady: () => ready,
    loadState: async id => { visits.push(id); return fixture(id); },
    moveState: async id => { moves++; const state = fixture(id); state.view.moved = true; return state; },
    operatorAccess: id => id === 123,
  });
  const telegram = { "X-Telegram-Init-Data": signedTelegram() };
  const same = { Origin: origin, "Sec-Fetch-Site": "same-origin" };
  await serve(handler, async url => {
    const req = (path, method, headers = {}, body) => fetch(url + path, { method, headers, body });
    const mini = await req("/city-app", "GET");
    assert.match(await mini.text(), /telegram\.org\/js/);
    const web = await req("/city-web", "GET");
    assert.doesNotMatch(await web.text(), /<script src="https:\/\/telegram\.org/);
    assert.equal(web.headers.get("cache-control"), "no-store");
    assert.equal(web.headers.get("x-frame-options"), "DENY");
    assert.equal((await req("/city-web-session", "GET")).status, 401);
    assert.equal((await req("/city-web-pair-link", "POST")).status, 401);
    assert.equal((await req("/city-web-pair-link", "GET", telegram)).status, 405);
    assert.equal((await req("/city-web-pair-link", "POST", { "X-Telegram-Init-Data": signedTelegram(789) })).status, 401);
    assert.equal((await req("/city-web-pair-link", "POST", { ...telegram, Origin: "https://unrelated.test" })).status, 403);
    const branch = await req("/city-api", "GET", telegram);
    const projected = await branch.json();
    assert.equal(projected.webAvailable, true);
    assert.equal(projected.operatorAccess, true);
    const link = await (await req("/city-web-pair-link", "POST", telegram)).json();
    const exchangeBody = JSON.stringify({ proof: proofOf(link) });
    assert.equal((await req("/city-web-exchange", "POST", { "Content-Type": "application/json" }, exchangeBody)).status, 403);
    assert.equal((await req("/city-web-exchange", "POST", { ...same, "Content-Type": "text/plain" }, exchangeBody)).status, 415);
    assert.equal((await req("/city-web-exchange", "POST", { ...same, "Content-Type": "application/json" }, "x".repeat(300))).status, 413);
    const readExchange = () => req("/city-web-exchange", "POST", { ...same, "Content-Type": "application/json" }, exchangeBody);
    const exchange = await readExchange();
    assert.equal(exchange.status, 200);
    const cookie = exchange.headers.get("set-cookie");
    assert.match(cookie, new RegExp("^" + CITY_WEB_COOKIE + "="));
    assert.match(cookie, /; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
    assert.equal((await readExchange()).status, 401);
    const browser = { Cookie: value(cookie), ...same };
    assert.deepEqual(await (await req("/city-web-session", "GET", browser)).json(), { ok: true });
    const city = await (await req("/city-api", "GET", browser)).json();
    assert.equal(city.currentId, "center");
    assert.equal(Object.hasOwn(city,"webAvailable"), false);
    assert.equal(Object.hasOwn(city,"operatorAccess"), false);
    assert.deepEqual(visits,[123,123]);
    assert.equal((await req("/city-api", "GET", { ...browser, "X-Telegram-Init-Data": "bad" })).status, 401);
    assert.equal((await req("/city-api", "GET", { ...browser, "X-Telegram-Init-Data": "" })).status, 401);
    assert.equal((await req("/city-web-pair-link", "POST", browser)).status, 401);
    const route = { "X-City-From": "center", "X-City-To": "cafe" };
    assert.equal((await req("/city-move", "POST", { Cookie: value(cookie), ...route })).status, 403);
    assert.equal((await req("/city-move", "POST", { ...browser, ...route, Origin: "https://unrelated.test" })).status, 403);
    assert.equal((await req("/city-move", "POST", { ...browser, ...route, "Sec-Fetch-Site":"same-site" })).status, 403);
    assert.equal(moves, 0);
    assert.equal((await req("/city-move", "POST", { ...browser, ...route })).status, 200);
    assert.equal((await req("/city-move", "POST", { ...telegram, ...route })).status, 200);
    assert.equal(moves, 2);
    assert.equal((await req("/city-web-logout", "POST", { Cookie:value(cookie) })).status, 403);
    const logout = await req("/city-web-logout", "POST", browser);
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie"), /; Max-Age=0; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
    ready = false;
    assert.equal((await req("/city-api", "GET", browser)).status, 503);
  });
});

test("web auth remains unavailable when disabled or missing an origin", async () => {
  for (const options of [{webAccessEnabled:false,webOrigin:origin},{webAccessEnabled:true}]) {
    const handler = createCityMiniHandler({ ...options, botToken:token,allowedUsers,
      loadState:async()=>({view:{location:{id:"center",links:[]}},visitors:[]}) });
    await serve(handler, async url => {
      assert.equal((await fetch(url+"/city-web")).status,404);
      assert.equal((await fetch(url+"/city-web-session")).status,404);
      assert.equal((await fetch(url+"/city-api",{headers:{ Cookie:CITY_WEB_COOKIE+"=test" }})).status,401);
      const response=await fetch(url+"/city-api",{headers:{"X-Telegram-Init-Data":signedTelegram()}});
      assert.equal(response.status,200);
      assert.equal(Object.hasOwn(await response.json(),"webAvailable"),false);
    });
  }
});

test("home-screen app assets are same-origin, bounded and never expose world data", async () => {
  const handler = createCityMiniHandler({ webAccessEnabled:true,webOrigin:origin,botToken:token,allowedUsers,
    loadState:()=>assert.fail("Public install assets must not load city data") });
  await serve(handler, async url => {
    const web=await fetch(url+"/city-web");
    const html=await web.text();
    assert.match(html, /rel="manifest" href="\/city-web\/manifest.webmanifest"/);
    assert.match(html, /rel="apple-touch-icon" href="\/city-web\/icon-180.png"/);
    assert.match(html, /<form id="city-web-paste-form"[^>]*>\s*<label for="city-web-paste">Код доступа<\/label>/);
    assert.match(html, /id="city-web-paste-submit" type="submit">Войти в Новоленд/);
    assert.doesNotMatch(html, /Вставить ссылку вручную|Подключение к Telegram|Получить код для входа»\.<\/p>/);
    assert.match(html, /Загрузка Новоленда…/);
    assert.match(html, /Введи личный код доступа к Новоленду\./);
    assert.match(web.headers.get("content-security-policy"), /manifest-src 'self'/);
    const mini=await fetch(url+"/city-app");
    const miniHtml=await mini.text();
    assert.doesNotMatch(miniHtml, /rel="manifest"|id="city-web-paste-form"/);
    assert.match(miniHtml, /<textarea id="city-web-pair-code" rows="2" readonly hidden/);
    const path="/city-web/manifest.webmanifest";
    const manifestResponse=await fetch(url+path);
    assert.match(manifestResponse.headers.get("content-type"), /^application\/manifest\+json/);
    assert.equal(manifestResponse.headers.get("set-cookie"),null);
    const manifest=await manifestResponse.json();
    assert.deepEqual([manifest.id,manifest.start_url,manifest.scope,manifest.display],
      ["/city-web","/city-web","/city-web","standalone"]);
    assert.equal((await fetch(url+path,{method:"POST"})).status,405);
    assert.equal((await fetch(url+path,{method:"HEAD"})).headers.get("content-type"),manifestResponse.headers.get("content-type"));
    for (const icon of manifest.icons) {
      assert.match(icon.src,/^\/city-web\/icon-\d+\.png$/);
      const response=await fetch(url+icon.src);
      assert.equal(response.headers.get("content-type"),"image/png");
      const bytes=Buffer.from(await response.arrayBuffer());
      assert.equal(bytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
      assert.equal(bytes.readUInt32BE(16)+"x"+bytes.readUInt32BE(20),icon.sizes);
    }
    assert.equal((await fetch(url+"/city-web/icon-256.png")).status,404);
    assert.equal((await fetch(url+"/city-api")).status,401);
  });
});

test("manual same-origin pairing accepts only a valid local link or bare one-time code", async () => {
  const {readCityPairInput}=await import("../src/city-web-install.js");
  const proof="a".repeat(43), local=origin+"/city-web#pair="+proof;
  assert.equal(readCityPairInput(local,origin),proof);
  assert.equal(readCityPairInput(" "+proof+" ",origin),proof);
  for(const bad of [proof+"!",local+"#",local+"?z=1","https://other.example.test/city-web#pair="+proof,
    origin+"/city-web?x=1#pair="+proof,"javascript:"+proof,origin+"/city-web/pair#pair="+proof,
    origin.replace("https://","https://x@")+"/city-web#pair="+proof]){
    assert.equal(readCityPairInput(bad,origin),null,bad);
  }
});

test("web startup negotiates compression, and only the exact public bundle is cached", async () => {
  const handler = createCityMiniHandler({webAccessEnabled:true,webOrigin:origin,botToken:token,allowedUsers,
    loadState:()=>assert.fail("Public startup must not load city data")});
  await serve(handler,async url=>{
    const plain=await fetch(url+"/city-web",{headers:{"Accept-Encoding":"identity"}});
    const html=await plain.text();
    const script=/src="(\/city-app\.js\?v=[0-9a-f]{32})"/.exec(html)?.[1];
    assert.ok(script);
    const compressed=await fetch(url+"/city-web",{headers:{"Accept-Encoding":"br, gzip"}});
    assert.equal(compressed.headers.get("content-encoding"),"br");
    assert.equal(compressed.headers.get("cache-control"),"no-store");
    assert.equal(compressed.headers.get("vary"),"Accept-Encoding");
    assert.ok(Number(compressed.headers.get("content-length"))<Number(plain.headers.get("content-length"))/2);
    assert.equal(await compressed.text(),html);
    const legacy=await fetch(url+"/city-app.js",{headers:{"Accept-Encoding":"identity"}});
    const bundle=await legacy.text();
    assert.equal(legacy.headers.get("cache-control"),"no-store");
    const versioned=await fetch(url+script,{headers:{"Accept-Encoding":"gzip"}});
    assert.equal(versioned.headers.get("content-encoding"),"gzip");
    assert.equal(versioned.headers.get("cache-control"),"public, max-age=31536000, immutable");
    assert.equal(versioned.headers.get("vary"),"Accept-Encoding");
    assert.ok(Number(versioned.headers.get("content-length"))<Number(legacy.headers.get("content-length"))/2);
    assert.equal(await versioned.text(),bundle);
    const wrong=await fetch(url+"/city-app.js?v=stale",{headers:{"Accept-Encoding":"br;q=0, gzip;q=0.5, identity;q=0"}});
    assert.equal(wrong.headers.get("cache-control"),"no-store");
    assert.equal(wrong.headers.get("content-encoding"),"gzip");
    assert.equal(await wrong.text(),bundle);
    const reject=await fetch(url+script,{headers:{"Accept-Encoding":"*;q=0"}});
    assert.equal(reject.status,406);
    const session=await fetch(url+"/city-web-session",{headers:{"Accept-Encoding":"br, gzip"}});
    assert.equal(session.status,401);
    assert.equal(session.headers.get("cache-control"),"no-store");
  });
});

test("Telegram copies a fresh standalone code without opening Safari; denied clipboard has a selectable fallback", async () => {
  const {runInNewContext}=await import("node:vm");
  const {cityMiniScript}=await import("../src/city-mini-page.js");
  const from=cityMiniScript.indexOf("  let webPairTimer;");
  const to=cityMiniScript.indexOf('  byId("city-web-pair-open").addEventListener("click"',from);
  assert.ok(from>=0&&to>from);
  for(const deny of [false,true]){
    const nodes=new Map(), copied=[], timers=[], events={};
    const document={hidden:true,addEventListener:(k,v)=>{events[k]=v;}};
    const proof="a".repeat(43), path="/city-web#pair="+proof, updated="/city-web#pair="+"b".repeat(43);
    const byId=id=>{
      if(!nodes.has(id))nodes.set(id,{
        hidden:true,value:"",attributes:{},callbacks:{},
        setAttribute(k,v){this.attributes[k]=v;},getAttribute(k){return this.attributes[k]??null;},
        removeAttribute(k){delete this.attributes[k];},addEventListener(k,v){this.callbacks[k]=v;},
        focus(){this.focused=true;},select(){this.selected=true;},
      });
      return nodes.get(id);
    };
    let requests=0;
    runInNewContext(cityMiniScript.slice(from,to),{
      byId,document,webSurface:false,webPairPending:false,hasCityIdentity:()=>true,data:{webAvailable:true},
      cityFetch:async p=>{assert.equal(p,"/city-web-pair-link");requests++;return {ok:true,json:async()=>({path:requests===1?path:updated,expiresIn:300})};},
      cityAuthHeaders:()=>({}),isCityPairPath:p=>p===path||p===updated,
      navigator:{clipboard:{writeText:async v=>{if(deny)throw Error("denied");copied.push(v);}}},
      setTimeout:fn=>timers.push(fn),clearTimeout:()=>{},
    });
    await byId("city-web-pair-request").callbacks.click();
    assert.equal(byId("city-web-pair-copy").hidden,false);
    await byId("city-web-pair-copy").callbacks.click();
    assert.equal(requests,1);
    assert.deepEqual(copied,deny?[]:[proof]);
    const field=byId("city-web-pair-code");
    assert.equal(field.hidden,!deny);
    assert.equal(field.value,deny?proof:"");
    if(deny)assert.equal(field.selected,true);
    await timers[0]();
    assert.equal(requests,1);
    assert.equal(field.value,"");
    assert.equal(byId("city-web-pair-copy").hidden,true);
    document.hidden=false;
    await events.visibilitychange();
    assert.equal(requests,1);
    byId("settings-panel").hidden=false;
    byId("city-web-pair-settings").hidden=false;
    await events.visibilitychange();
    assert.equal(requests,2);
    assert.equal(byId("city-web-pair-open").getAttribute("href"),updated);
    assert.deepEqual(copied,deny?[]:[proof]);
    await timers[1]();
    assert.equal(requests,3);
  }
});

test("visible standalone entry shows progress, recovery and success without changing its login protocol", async () => {
  const {runInNewContext}=await import("node:vm");
  const {cityMiniScript}=await import("../src/city-mini-page.js");
  const from=cityMiniScript.indexOf("  async function openStandaloneCity(");
  const to=cityMiniScript.indexOf("  const isCityPairPath=",from);
  assert.ok(from>=0&&to>from);
  const nodes=new Map(), calls=[], proof="a".repeat(43);
  const byId=id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);};
  let exchange, session=401, opened=0;
  const submit=runInNewContext(cityMiniScript.slice(from,to)+"\nopenStandaloneCity",{
    byId,webSurface:true,webAuthenticated:false,webAuthenticating:false,
    window:{location:{hash:""},history:{replaceState(){}}},
    AbortController,setTimeout,clearTimeout,load:()=>{opened++;},
    fetch:async(path,options)=>{
      calls.push(path);
      if(path==="/city-web-exchange"){
        assert.equal(JSON.parse(options.body).proof,proof);
        return new Promise(resolve=>{exchange=resolve;});
      }
      return {ok:session===200,status:session};
    },
  });
  const first=submit(proof);
  assert.equal(byId("city-web-paste-submit").disabled,true);
  assert.equal(byId("city-web-paste-status").textContent,"Проверяем код…");
  exchange({ok:false,status:401});
  await first;
  assert.match(byId("city-web-paste-status").textContent,/истёк.*личный код доступа/);
  assert.doesNotMatch(byId("city-web-paste-status").textContent,/Telegram/);
  assert.equal(byId("city-web-paste-submit").disabled,false);
  assert.equal(opened,0);

  session=200;
  const second=submit(proof);
  exchange({ok:true,status:200});
  await second;
  assert.equal(opened,1);
  assert.equal(byId("city-web-gate").hidden,true);
  assert.equal(byId("city-shell").hidden,false);
  assert.deepEqual(calls,["/city-web-exchange","/city-web-session","/city-web-exchange","/city-web-session"]);
});

test("standalone web city uses its own secret, keeps direct identity, rejects Telegram credentials", async () => {
  const proof = "r".repeat(43);
  const directAccessHash = createHash("sha256").update(proof).digest("base64url");
  const sessionSecret = createHash("sha256").update("independent test secret").digest("base64url");
  const visits = [];
  const handler = createCityMiniHandler({
    webAccessEnabled:true,webOrigin:origin,webSessionSecret:sessionSecret,allowedUsers,
    directAccessHash,directUserId:123,loadState:async id => {
      visits.push(id);
      return {view:{location:{id:"center",links:[]}},visitors:[]};
    }
  });
  const legacyCookie = value(createAuth({directAccessHash,directUserId:123}).exchange(proof));
  await serve(handler, async url => {
    const headers = {Origin:origin,"Sec-Fetch-Site":"same-origin","Content-Type":"application/json"};
    assert.equal((await fetch(url+"/city-web")).status,200);
    assert.equal((await fetch(url+"/city-api",{headers:{Cookie:legacyCookie}})).status,401);
    assert.equal((await fetch(url+"/city-api",{headers:{"x-telegram-init-data":signedTelegram()}})).status,401);
    assert.equal((await fetch(url+"/city-web-pair-link",{method:"POST",headers:{...headers,"x-telegram-init-data":signedTelegram()}})).status,401);
    assert.equal((await fetch(url+"/city-web-exchange",{method:"POST",headers,body:JSON.stringify({proof:"z".repeat(43)})})).status,401);
    const result = await fetch(url+"/city-web-exchange",{method:"POST",headers,body:JSON.stringify({proof})});
    assert.equal(result.status,200);
    const cookie = value(result.headers.get("set-cookie"));
    assert.equal((await fetch(url+"/city-api",{headers:{Cookie:cookie}})).status,200);
    assert.deepEqual(visits,[123]);
    assert.equal((await fetch(url+"/city-api",{headers:{Cookie:cookie,Origin:"https://other.example.test"}})).status,403);
  });
});
