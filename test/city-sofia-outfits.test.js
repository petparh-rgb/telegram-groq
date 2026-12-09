import test from "node:test";
import assert from "node:assert/strict";
import {cityCharacterCutout,cityCutoutLooks} from "../src/city-character-cutouts.js";
import {cityVenueArt,cityVenueAsset} from "../src/city-venue-art.js";
import {getCityLocation,validateCityMove} from "../src/city-navigation.js";
const sofia="a68131a1-65b5-4fcc-a948-6ac7bc136c70";
const artem="0129819b-5b1b-4509-bca6-8b4fc08f99ca";
test("Sofia's outfits and turned poses use distinct bundled transparent assets",()=>{
  assert.deepEqual(cityCutoutLooks,["cafe","gym","home","cafe-turn","gym-turn","home-turn"]);
  const images=cityCutoutLooks.map(look=>cityCharacterCutout(sofia,look));
  for(const image of images)assert.equal(image.contentType,"image/webp");
  assert.equal(new Set([cityCharacterCutout(sofia),...images]).size,7);
  assert.equal(cityCharacterCutout(artem,"home-turn"),cityCharacterCutout(artem));
  assert.equal(cityCharacterCutout(sofia,"../../bank"),cityCharacterCutout(sofia));
});
test("gym and both distinct shower interiors are static and already walkable",()=>{
  for(const [id,parent] of [["gym","mall"],["gymshower","gym"],["homebathroom","home"]]){
    const image=cityVenueAsset(cityVenueArt[id].src);
    assert.ok(image.length>0&&image.length<128*1024);
    assert.equal(image.toString("ascii",8,12),"WEBP");
    assert.ok(getCityLocation(id).links.includes(parent));
    assert.ok(validateCityMove(id,parent,new Date("2026-12-09T12:00:00Z")));
  }
  assert.equal(getCityLocation("homebathroom").private,true);
  assert.equal(getCityLocation("gymshower").private,true);
});
