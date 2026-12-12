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
