import test from "node:test";
import assert from "node:assert/strict";
import {createCityImageStorage,inspectCityImage,readCurrentCityScene} from "../src/city-image-storage.js";
import {createHash} from "node:crypto";

const id=n=>"20000000-0000-0000-0000-"+String(n).padStart(12,"0");
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yQAAAAASUVORK5CYII=","base64");
const altered=Buffer.from(png);altered[30]^=1;
function mockStorage({isPublic=false,objects=new Map(),failWrite=false}={}){
 const calls=[];
 const fetchImpl=async(url,init)=>{
   calls.push({url,method:init.method||"GET",headers:init.headers});
   const path=new URL(url).pathname.replace("/storage/v1/","");
   if(path.startsWith("bucket/")){
     const bucket=path.slice(7);return Response.json({id:bucket,public:bucket==="character-portraits"||isPublic});
   }
   if(path.startsWith("object/authenticated/")){
     const object=objects.get(path.slice("object/authenticated/".length));
     return object?new Response(object):new Response(null,{status:404});
   }
   if(init.method==="POST"){
     const key=path.slice("object/".length);
     if(failWrite)return new Response(null,{status:500});
     if(objects.has(key))return new Response(null,{status:409});
     objects.set(key,Buffer.from(init.body));return Response.json({Key:key});
   }
   throw new Error("Unexpected request");
 };
 return {objects,calls,storage:createCityImageStorage({supabaseUrl:"https://project.invalid",apiKey:"test-server-key",fetchImpl})};
}
test("verified upload is idempotent and never overwrites a different image",async()=>{
 const {storage,calls,objects}=mockStorage();
 const result=await storage.uploadScene({assetId:id(1),bytes:png});
 assert.equal(result.objectKey,"scenes/"+id(1)+".png");
 assert.equal(result.sha256,createHash("sha256").update(png).digest("hex"));
 assert.equal(result.reused,false);
 assert.equal((await storage.uploadScene({assetId:id(1),bytes:png})).reused,true);
 await assert.rejects(storage.uploadScene({assetId:id(1),bytes:altered}));
 assert.equal(calls.filter(c=>c.method==="POST").length,1);
 assert.equal(calls.find(c=>c.method==="POST").headers["x-upsert"],"false");
 assert.deepEqual(objects.get("city-scene-art/"+result.objectKey),png);
});
test("private scene bucket must be private; reject wrong formats, oversized images, arbitrary IDs",async()=>{
 const {storage,calls}=mockStorage({isPublic:true});
 await assert.rejects(storage.uploadScene({assetId:id(1),bytes:png}));
 assert.equal(calls.some(c=>c.method==="POST"),false);
 assert.throws(()=>inspectCityImage(Buffer.from("<svg onload='x'/>")));
 assert.throws(()=>inspectCityImage(Buffer.alloc(8*1024*1024+1)));
 await assert.rejects(storage.uploadScene({assetId:"../file",bytes:png}));
 await assert.rejects(mockStorage({failWrite:true}).storage.uploadScene({assetId:id(1),bytes:png}));
});
test("portrait and avatar versions use existing public portrait bucket without replacing profile",async()=>{
 const {storage}=mockStorage();
 const result=await storage.uploadPortrait({characterId:id(2),assetId:id(3),kind:"avatar",bytes:png});
 assert.equal(result.url,"https://project.invalid/storage/v1/object/public/character-portraits/profiles/"+id(2)+"/avatar/"+id(3)+".png");
 await assert.rejects(storage.uploadPortrait({characterId:id(2),assetId:id(3),kind:"scene",bytes:png}));
});
const world=id(50),assetId=id(51),now=Date.parse("2026-12-06T22:04:00Z");
const asset={id:assetId,sha256:createHash("sha256").update(png).digest("hex"),worldId:world,objectKey:"scenes/"+assetId+".png",approved:true,locationId:"clubbar",kind:"environment",action:"environment",characterIds:[],light:"night",viewpoint:"standing"};
const state={povWorldId:world,view:{location:{id:"clubbar"},positionUpdatedAt:"2026-12-06T22:00:00Z"},viewpoint:"standing",light:"night",cityTime:{revision:1}};
test("image bytes returned only for the current authorized selection, rechecked after I/O",async()=>{
 let reads=0,loads=0;
 const storage={readScene:async()=>{reads++;return {bytes:png,contentType:"image/png"};}};
 const loadVisualState=async()=>{loads++;return {state,assets:[asset]};};
 assert.deepEqual(await readCurrentCityScene({loadVisualState,storage,requestedAssetId:assetId,now:()=>now}),{bytes:png,contentType:"image/png"});
 assert.equal(loads,2);assert.equal(reads,1);
 assert.equal(await readCurrentCityScene({loadVisualState,storage,requestedAssetId:id(99),now:()=>now}),null);
 assert.equal(reads,1);
 let n=0;
 const moved=async()=>({state:n++?{...state,view:{...state.view,location:{id:"clubdance"}}}:state,assets:[asset]});
 assert.equal(await readCurrentCityScene({loadVisualState:moved,storage,requestedAssetId:assetId,now:()=>now}),null);
});
