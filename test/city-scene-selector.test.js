import test from "node:test";
import assert from "node:assert/strict";
import {selectCityScene,validateSceneAsset} from "../src/city-scene-selector.js";
const id=i=>"20000000-0000-0000-0000-"+String(i).padStart(12,"0");
const world=id(1),sofia=id(2),mark=id(3),roman=id(4),now=Date.parse("2026-12-06T22:04:00Z");
const base={sha256:"a".repeat(64),worldId:world,locationId:"clubbar",approved:true,viewpoint:"standing",light:"night"};
const asset=(i,extra)=>({...base,id:id(i),objectKey:"scenes/"+id(i)+".webp",...extra});
const empty=asset(10,{kind:"environment",action:"environment",characterIds:[]});
const pair=asset(11,{kind:"scene",action:"sitting_at_bar",characterIds:[sofia,mark],continuityKey:"evening_v1"});
const solo=asset(12,{kind:"scene",action:"sitting_at_bar",characterIds:[sofia],continuityKey:"evening_v1"});
const state={view:{location:{id:"clubbar"},positionUpdatedAt:"2026-12-06T22:00:00Z"},povWorldId:world,viewpoint:"standing",light:"night",cityTime:{revision:7},characters:[{characterId:sofia},{characterId:mark},{characterId:roman}]};
const evidence={source:"max_scene_observation",visibility:"confirmed",public:true,occluded:false,worldId:world,locationId:"clubbar",positionUpdatedAt:state.view.positionUpdatedAt,clockRevision:7,viewpoint:"standing",light:"night",eventId:id(20),characterIds:[mark,sofia],action:"sitting_at_bar",continuityKey:"evening_v1",observedAt:"2026-12-06T22:03:00Z"};
const select=(e=evidence,s=state,a=[empty,pair,solo])=>selectCityScene({state:{...s,confirmedScene:e},assets:a,now});
test("Sofia and Mark at the bar: match exact unordered roster, action and continuity",()=>{
 assert.deepEqual(select(),{status:"observed",assetId:pair.id,illustration:"exact"});
 assert.equal(select({...evidence,characterIds:[sofia]}).assetId,solo.id);
 assert.deepEqual(select({...evidence,characterIds:[sofia,mark,roman]}),{status:"observed",assetId:empty.id,illustration:"environment"});
});
test("no joint scene based only on co-location, schedules or individual sightings",()=>{
 assert.deepEqual(select(null),{status:"unknown",assetId:empty.id,illustration:"environment"});
 for(const source of ["schedule","max_observation","public_group_plan"]){assert.equal(select({...evidence,source}).assetId,empty.id);}
});
test("stale, hidden, mismatched and future evidence never shows the pair",()=>{
 for(const patch of [{worldId:id(99)},{locationId:"clublounge"},{visibility:"possible"},{occluded:true},{public:false},{clockRevision:6},{positionUpdatedAt:"2026-12-06T21:59:00Z"},{viewpoint:"seated"},{light:"day"},{observedAt:"2026-12-06T21:58:00Z"},{observedAt:"2026-12-06T22:05:00Z"}])assert.equal(select({...evidence,...patch}).assetId,empty.id);
});
test("later contrary location and missing roster member invalidate observed scene",()=>{
 assert.equal(select(evidence,{...state,characters:[{characterId:sofia},{characterId:mark,observedLocation:{locationId:"clubdance",observedAt:"2026-12-06T22:03:30Z"}}]}).assetId,empty.id);
 assert.equal(select(evidence,{...state,characters:[{characterId:sofia}]}).assetId,empty.id);
});
test("unapproved, wrong world, other zone, action, light or continuity cannot substitute",()=>{
 for(const patch of [{approved:false},{worldId:id(99)},{locationId:"clublounge"},{action:"talking"},{light:"day"},{continuityKey:"other"}])assert.equal(select(evidence,state,[empty,{...pair,...patch}]).assetId,empty.id);
 assert.deepEqual(select(evidence,state,[]),{status:"observed",assetId:null,illustration:null});
});
test("private zones, active story/call, time skip and wizard suppress all scene images",()=>{
 for(const patch of [{paused:true},{storyActive:true},{callActive:true},{wizardActive:true},{cityTime:{pending:true}},{view:{location:{id:"nonexistent-private-zone"}}}])assert.deepEqual(select(evidence,{...state,...patch}),{status:"unavailable",assetId:null,illustration:null});
});
test("catalog rejects untrusted URLs, path traversal, duplicate actors and invalid metadata",()=>{
 for(const patch of [{objectKey:"https://other.invalid/image.jpg"},{objectKey:"scenes/../../secret.jpg"},{characterIds:[sofia,sofia]},{locationId:"home"},{kind:"unknown"},{approved:false}])assert.equal(validateSceneAsset({...pair,...patch}),null);
 assert.equal(validateSceneAsset({...empty,characterIds:[sofia]}),null);
 assert.equal(select(evidence,state,[pair,{...pair}]).assetId,null);
});

test("neutral location art may use other lighting but exact scenes never do",()=>{const day={...state,light:"day"};assert.equal(select(null,day,[empty,pair]).assetId,empty.id);assert.equal(select({...evidence,light:"day"},day,[pair]).assetId,null);const exactDay={...empty,id:id(50),objectKey:"scenes/"+id(50)+".webp",light:"day"};assert.equal(select(null,day,[empty,exactDay]).assetId,exactDay.id);});

test("home static art only in current world and exact zone, never private actor scenes",()=>{const h={...empty,locationId:"homehall"}, hs={...state,view:{...state.view,location:{id:"homehall"}}};assert.equal(select(null,hs,[h]).assetId,h.id);assert.equal(select(null,hs,[{...h,worldId:id(99)}]).assetId,null);assert.equal(select(null,hs,[{...h,locationId:"homeliving"}]).assetId,null);assert.equal(validateSceneAsset({...pair,locationId:"homehall"}),null);assert.equal(validateSceneAsset({...empty,locationId:"nonexistent-private-zone"}),null);assert.equal(select(null,{...hs,paused:true},[h]).assetId,null);});

test("static gym and restaurant interior art does not permit private actor scenes",()=>{for(const locationId of ["gymchanging","gymshower","gymrestroom","restroom","caferestroom"]){const a={...empty,locationId};const st={...state,view:{...state.view,location:{id:locationId}}};assert.equal(select(null,st,[a]).assetId,a.id);assert.equal(validateSceneAsset({...pair,locationId}),null);assert.equal(select(null,{...st,paused:true},[a]).assetId,null);assert.equal(select(null,st,[{...a,worldId:id(99)}]).assetId,null);}});

test("mall restroom static architecture remains scoped and excludes actor scenes",()=>{const locationId="mallrestroom",a={...empty,locationId},st={...state,view:{...state.view,location:{id:locationId}}};assert.equal(select(null,st,[a]).assetId,a.id);assert.equal(validateSceneAsset({...pair,locationId}),null);assert.equal(select(null,{...st,paused:true},[a]).assetId,null);assert.equal(select(null,st,[{...a,worldId:id(99)}]).assetId,null);});

test("private office architecture remains scoped and excludes actor scenes",()=>{for(const locationId of ["officemeeting","officerestroom"]){const a={...empty,locationId},st={...state,view:{...state.view,location:{id:locationId}}};assert.equal(select(null,st,[a]).assetId,a.id);assert.equal(validateSceneAsset({...pair,locationId}),null);assert.equal(select(null,{...st,paused:true},[a]).assetId,null);assert.equal(select(null,st,[{...a,worldId:id(99)}]).assetId,null);}});

test("static club interiors never represent private actor observations",()=>{for(const locationId of ["clubstallone","clubstalltwo","clubstallthree"]){const a={...empty,locationId},st={...state,view:{...state.view,location:{id:locationId}}};assert.equal(select(null,st,[a]).assetId,a.id);assert.equal(validateSceneAsset({...pair,locationId}),null);assert.equal(select(evidence,st,[a]).illustration,"environment");assert.equal(select(null,{...st,paused:true},[a]).assetId,null);assert.equal(select(null,st,[{...a,worldId:id(99)}]).assetId,null);}});

test("park restroom static architecture remains scoped and excludes actor scenes",()=>{const locationId="parkrestroom",a={...empty,locationId},st={...state,view:{...state.view,location:{id:locationId}}};assert.equal(select(null,st,[a]).assetId,a.id);assert.equal(validateSceneAsset({...pair,locationId}),null);assert.equal(select(null,{...st,paused:true},[a]).assetId,null);assert.equal(select(null,st,[{...a,worldId:id(99)}]).assetId,null);});

test("waterfront restroom static architecture remains scoped and excludes actor scenes",()=>{const locationId="waterrestroom",a={...empty,locationId},st={...state,view:{...state.view,location:{id:locationId}}};assert.equal(select(null,st,[a]).assetId,a.id);assert.equal(validateSceneAsset({...pair,locationId}),null);assert.equal(select(null,{...st,paused:true},[a]).assetId,null);assert.equal(select(null,st,[{...a,worldId:id(99)}]).assetId,null);});
