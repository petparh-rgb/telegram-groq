import test from "node:test";
import assert from "node:assert/strict";
import {getCityLocation} from "../src/city-navigation.js";
import {cityCastFloorCalibrations,cityCastHeightRatios,cityStandingScale} from "../src/city-cast-placement.js";
import {cityMiniScript} from "../src/city-mini-page.js";

test("the same resident keeps the same standing ratio regardless of visit order",()=>{
 const ids=Object.keys(cityCastHeightRatios);
 const values=ids.map(id=>[id,cityStandingScale(id,cityCastHeightRatios,.96)]);
 const reverse=new Map([...ids].reverse().map(id=>[id,cityStandingScale(id,cityCastHeightRatios,.96)]));
 for(const [id,value] of values)assert.equal(reverse.get(id),value);
 assert.equal(cityStandingScale("synthetic-npc",cityCastHeightRatios),1.03);
 assert.doesNotMatch(cityMiniScript,/depthSlots\[.*length/);
});

test("measured floor bands stay inside both viewports and keep the short landscape sidebar clear",()=>{
 assert.ok(Object.keys(cityCastFloorCalibrations).length>=10);
 for(const [id,anchors] of Object.entries(cityCastFloorCalibrations)){
   assert.equal(getCityLocation(id)?.id,id);
   for(const [x,w,y,scale] of [anchors.slice(0,4),anchors.slice(4)]){
    assert.ok(x-w/2>=0 && x+w/2<=100,id);
    assert.ok(y>=60 && y<=90 && scale>=.7 && scale<=1,id);
   }
   assert.ok(anchors[4]-anchors[5]/2>=45,id);
 }
 assert.ok(cityCastFloorCalibrations.homehall[0]-cityCastFloorCalibrations.homehall[1]/2>=60);
});

test("the foreground scale uses the plate height and cover crop, not window height or cast order",async()=>{
 const {cityArchitecturalFloorReferences:ref,projectCityArchitecturalFloor:p}=await import("../src/city-cast-placement.js");
 const portrait=p(ref.homehall,390,844,1672,941);
 assert.ok(portrait.standingHeight>=335 && portrait.standingHeight<=355,portrait);
 assert.ok(portrait.x-portrait.width/2>=12);
 assert.ok(portrait.x+portrait.width/2<=378);
 assert.equal(p(ref.homehall,390,844,0,0),null);
 const wide=p(ref.cityhall,844,390,960,540);
 assert.ok(wide.standingHeight>=165 && wide.y<=367,wide);
 assert.ok(wide.x-wide.width/2>=844*.475);
});

test("every bundled interior uses a calibration for the exact artwork",async()=>{
 const {cityVenueArt,cityVenueAsset}=await import("../src/city-venue-art.js");
 const {createHash}=await import("node:crypto");
 const {cityArchitecturalFloorReferences:ref,projectCityArchitecturalFloor:p}=await import("../src/city-cast-placement.js");
 for(const [id,art] of Object.entries(cityVenueArt)){
  const r=ref[id];
  assert.ok(r,id);
  assert.equal(r.digest,createHash("sha256").update(cityVenueAsset(art.src)).digest("hex"),id);
  for(const [width,height] of [[320,568],[390,844],[667,375],[844,390],[932,430],[1440,900]]){
   const fit=p(r,width,height,960,540);
   assert.ok(fit,id+" "+width+"×"+height);
   assert.ok(fit.y<=height-40,id);
   assert.ok(fit.x-fit.width/2>=12-Number.EPSILON*width && fit.x+fit.width/2<=width-12+Number.EPSILON*width,id);
   assert.ok(fit.standingHeight/height>=.28,id+" "+width+"×"+height);
  }
 }
});

test("clipped landscape contacts recede only along a measured clear aisle",async()=>{
 const {cityArchitecturalFloorReferences:ref,projectCityArchitecturalFloor:p}=await import("../src/city-cast-placement.js");
 const room=ref.stripclub,width=844,height=390;
 const result=p(room,width,height,960,540);
 const artHeight=width/960*540,dy=(height-artHeight)/2;
 const visibleFloor=(result.y-dy)/artHeight;
 assert.ok(visibleFloor>=room.minFloor && visibleFloor<room.floor);
 assert.ok(Math.abs((result.standingHeight/artHeight)/room.height -
  (visibleFloor-room.horizon)/(room.floor-room.horizon))<1e-8);
 assert.equal(p(room,1440,380,960,540),null);
});
