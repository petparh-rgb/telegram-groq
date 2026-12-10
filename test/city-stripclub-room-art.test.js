import test from "node:test";
import assert from "node:assert/strict";
import {cityVenueArt,cityVenueAsset} from "../src/city-venue-art.js";
const gallery=["stripclub","stripclubvip","stripclubprivate","stripclubrestroom"];
test("The strip club's public design assets are separate, fixed interiors",()=>{
 const paths=gallery.map(id=>cityVenueArt[id]?.src);
 assert.equal(new Set(paths).size,gallery.length);
 for(const [index,path] of paths.entries()){
   assert.match(path,new RegExp("^/city-venue-art/"+gallery[index]+"-[a-f0-9]{20}\\.webp$"));
   assert.ok(cityVenueAsset(path)?.length>1000);
   assert.ok(cityVenueAsset(path)?.length<512*1024);
 }
 assert.equal(cityVenueArt.stripclubstall,undefined);
 assert.ok(cityVenueArt.stripclubvip.floorPercent>=70);
});
