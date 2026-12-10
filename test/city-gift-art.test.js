import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {cityGiftArt,cityGiftAsset} from "../src/city-gift-art.js";
import {cityMiniHtml,cityMiniScript} from "../src/city-mini-page.js";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {CITY_CATALOG} from "../src/living-world/city-catalog.js";

test("shop art has a unique exact tile per SKU and reusable car keys artwork",()=>{
 assert.equal(Object.keys(cityGiftArt).length,26);
 const occupied=new Set();
 for(const [sku,slot] of Object.entries(cityGiftArt)){
  assert.ok(sku==="car_keys"||CITY_CATALOG[sku],sku);
  const position=slot.path+":"+slot.row+":"+slot.col;
  assert.ok(!occupied.has(position),position);
  occupied.add(position);
  assert.match(slot.path,/^\/city-gift-art\/(?:boutique|classics|coast)-[a-f0-9]{20}\.webp$/);
  assert.ok(cityGiftAsset(slot.path)?.length<150_000);
  assert.ok(cityMiniHtml.includes('data-gift-art="'+sku+'"'));
 }
 assert.match(cityMiniScript,/Количество: "\+remaining,item.sku/);
 assert.match(cityMiniScript,/Сейчас недоступно",product.id/);
 assert.notEqual(cityGiftArt.car_compact.col,cityGiftArt.car_business.col);
 assert.equal(cityGiftArt.gift_coast_voucher.grid,1);
 assert.doesNotMatch(cityMiniHtml,/background-position:NaN/);
});
test("immutable gift assets are served without reading any player's world",async()=>{
 const handler=createCityMiniHandler({botToken:"test",allowedUsers:new Set([1]),loadState:async()=>{throw new Error("Do not load world");}});
 const server=createServer((req,res)=>{if(!handler(req,res,new URL(req.url,"http://127.0.0.1").pathname)){res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 try{
  const path=cityGiftArt.car_keys.path,base="http://127.0.0.1:"+server.address().port;
  const get=await fetch(base+path),head=await fetch(base+path,{method:"HEAD"});
  assert.equal(get.status,200);
  assert.equal(head.status,200);
  assert.equal(get.headers.get("content-type"),"image/webp");
  assert.match(get.headers.get("cache-control"),/immutable/);
  assert.deepEqual(Buffer.from(await get.arrayBuffer()),cityGiftAsset(path));
  assert.equal((await head.arrayBuffer()).byteLength,0);
  assert.equal((await fetch(base+path,{method:"POST"})).status,405);
  assert.equal((await fetch(base+"/city-gift-art/unknown.webp")).status,404);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
