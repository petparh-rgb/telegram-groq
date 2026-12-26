import assert from "node:assert/strict";
import test from "node:test";
import { CITY_LOCATIONS } from "../src/city-navigation.js";
import { cityDepthProfiles, cityDepthSlots } from "../src/city-depth.js";
import { cityMiniScript,cityMiniHtml } from "../src/city-mini-page.js";
test("all City location IDs have bounded render-depth profiles",()=>{
  assert.equal(CITY_LOCATIONS.length,95);
  assert.deepEqual(Object.keys(cityDepthProfiles),CITY_LOCATIONS.map(x=>x.id));
  for (const [id,p] of Object.entries(cityDepthProfiles)) {
    assert(p.floor>=67 && p.floor<=76,id);
    assert(p.storyFloor>=80 && p.storyFloor<=92,id);
    assert(p.scale>=.80 && p.scale<=1.1,id);
    assert(Object.isFrozen(p),id);
  }
  assert.notDeepEqual(cityDepthProfiles.waterpier,cityDepthProfiles.clubstallone);
  assert.equal(cityDepthProfiles.homebathroom.kind,"narrow");
  assert.equal(cityDepthProfiles.clubdance.kind,"night");
});
test("sprites have distinct depth planes; custom composed scenes bypass layout adjustments",()=>{
  assert(cityDepthSlots[1].scale<cityDepthSlots[0].scale);
  assert(cityDepthSlots[1].depth<cityDepthSlots[0].depth);
  assert.match(cityMiniScript,/applyLocationDepth\(locationWindow,depth\)/);
  assert.match(cityMiniScript,/applyLocationDepth\(stage,depth\)/);
  assert.match(cityMiniHtml,/:not\(\[data-depth\]\):not\(\[data-framing\]\)/);
  assert.match(cityMiniHtml,/story-stage\[data-composition="home-sofia"\]/);
  assert.doesNotThrow(()=>new Function(cityMiniScript));
});
test("two-person bedroom foreground overrides generic depth without touching prepared compositions",()=>{
  const selector = '.story-stage[data-layout="bedroom-duo"][data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-cast';
  assert.ok(cityMiniHtml.includes(selector+'{inset:13% 6% 3%;gap:3%}'));
  assert.ok(cityMiniHtml.indexOf(selector) > cityMiniHtml.indexOf('.story-stage[data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-cast'));
  assert.ok(cityMiniHtml.includes('.story-stage[data-layout="bedroom-duo"][data-location-depth]:not([data-depth]):not([data-framing]) .story-stage-person:before'));
});
