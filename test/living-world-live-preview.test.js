import test from "node:test";
import assert from "node:assert/strict";
import {livingWorldPreview,sanitizeLivingWorldPreview} from "../src/living-world/live-preview.js";
const t=Date.parse("2026-12-07T12:00:00Z");
const input={worldId:"w",cityMs:t,roster:[{id:"a",name:"Алина",age:26},{id:"b",name:"Виктория",age:25},{id:"c",name:"Дарья",age:27}],characters:[{characterId:"a",presenceSource:"observed",observedLocation:{locationId:"cafe"}},{characterId:"b",presenceSource:"schedule",observedLocation:{locationId:"cafe"}},{characterId:"c",presenceSource:"observed",observedLocation:{locationId:"home"}}]};
test("read-only preview plans only from confirmed public positions",()=>{
 const copy=JSON.stringify(input);assert.deepEqual(livingWorldPreview(input),{mode:"shadow",residents:3,observed:1,proposals:1});assert.equal(JSON.stringify(input),copy);
});
test("disabled and paused modes never execute planning",()=>{
 assert.deepEqual(livingWorldPreview({...input,enabled:false}),{mode:"disabled"});assert.deepEqual(livingWorldPreview({...input,paused:true}),{mode:"paused"});
});
test("preview rejects invalid snapshot and sanitizes only aggregate fields",()=>{
 assert.deepEqual(livingWorldPreview({...input,worldId:""}),{mode:"unavailable"});
 assert.equal(sanitizeLivingWorldPreview({mode:"shadow",residents:1,observed:0,proposals:1}),null);
 assert.deepEqual(sanitizeLivingWorldPreview({mode:"shadow",residents:2,observed:1,proposals:1,secret:"not exposed"}),{mode:"shadow",residents:2,observed:1,proposals:1});
});
