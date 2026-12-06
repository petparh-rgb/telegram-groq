import test from "node:test";
import assert from "node:assert/strict";
import {groupFrameKey,groupFramePeople,backdropMatchesLight} from "../src/city-group-frame-key.js";
const a={id:"a",portraitUrl:"https://example.test/a"},b={id:"b",portraitUrl:"https://example.test/b"};
const state={povWorldId:"world",view:{location:{id:"cafe"}},viewpoint:"standing",light:"day",cityTime:{revision:1}};
const art={id:"art",sha256:"hash",light:"day"};
test("sort complete distinct portrait references by stable character ID",()=>{
 assert.deepEqual(groupFramePeople([b,a],()=>true),[a,b]);
 for(const rows of [[a,a],[a,{id:"b",portraitUrl:null}],[],Array(13).fill(a)])assert.equal(groupFramePeople(rows,()=>true),null);
});
test("cache identity changes for location, clock revision, portrait or background",()=>{
 const key=groupFrameKey(state,art,[a,b],"ordinary");
 for(const other of [{...state,cityTime:{revision:2}},{...state,view:{location:{id:"park"}}},{...state,light:"night"},{...state,viewpoint:"seated"}])assert.notEqual(groupFrameKey(other,art,[a,b],"ordinary"),key);
 assert.notEqual(groupFrameKey(state,{...art,id:"new"},[a,b],"ordinary"),key);
 assert.notEqual(groupFrameKey(state,art,[a,{...b,portraitUrl:"new"}],"ordinary"),key);
});
test("generated group backdrop must match lighting or be neutral",()=>{
 assert.equal(backdropMatchesLight(art,"day"),true);
 assert.equal(backdropMatchesLight(art,"night"),false);
 assert.equal(backdropMatchesLight({...art,light:"any"},"night"),true);
});
