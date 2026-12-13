import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaWardrobe,citySofiaPoseLooks,isCitySofiaWardrobeLook} from "../src/city-sofia-wardrobe.js";

test("Sofia's new catalogue has 27 distinct outfits; poses are not catalogue entries",()=>{
  assert.equal(citySofiaWardrobe.length,27);
  assert.equal(new Set(citySofiaWardrobe.map(row=>row[0])).size,27);
  assert.equal(new Set(citySofiaWardrobe.map(row=>row[1])).size,27);
  assert.equal(new Set(citySofiaWardrobe.map(row=>row[2])).size,6);
  for(const [id] of citySofiaWardrobe){
    assert.match(id,/^v[23]-[a-z0-9-]+$/);
    assert.ok(isCitySofiaWardrobeLook("wardrobe-"+id));
    assert.ok(!citySofiaPoseLooks.includes("wardrobe-"+id));
    assert.ok(!isCitySofiaWardrobeLook("wardrobe-"+id+"-unapproved"));
  }
});

test("Existing links and classified poses still resolve through the wardrobe allowlist",()=>{
  for(const id of ["wardrobe-signature-black","wardrobe-emerald-dinner","wardrobe-linen-wrap",...citySofiaPoseLooks])
    assert.ok(isCitySofiaWardrobeLook(id));
});

import {cityMiniHtml,cityMiniScript} from "../src/city-mini-page.js";
test("the mobile menu lists the 27 complete outfit IDs, grouped, with a separate automatic choice",()=>{
  const menu=cityMiniHtml.match(/<select id="city-sofia-look">(.*?)<\/select>/s)[1];
  assert.equal((menu.match(/<option /g)||[]).length,28);
  assert.equal((menu.match(/<optgroup /g)||[]).length,6);
  assert.ok(menu.startsWith('<option value="">По локации</option>'));
  for (const [id,label] of citySofiaWardrobe) assert.ok(menu.includes('value="wardrobe-'+id+'">'+label+'</option>'));
  for (const id of ["home-knit-reading","sport-black","evening-plum","evening-champagne","summer-linen","work-emerald","everyday-milk-cardigan"])
    assert.ok(cityMiniScript.includes('return "wardrobe-v2-'+id+'"'));
  assert.doesNotThrow(()=>new Function(cityMiniScript));
});

test("the wardrobe keeps the approved photos while floor calibration applies to the whole cast",()=>{
  assert.match(cityMiniScript,/floorCalibrations\[loc\.id\]/);
  assert.match(cityMiniScript,/standingScale\(person\.characterId,castRatios/);
  assert.doesNotMatch(cityMiniHtml,/data-sofia-clear-floor/);
});

test("the black satin look is separate from the cherry set and available in a solo bedroom scene",()=>{
  const black=citySofiaWardrobe.find(([id])=>id==="v2-home-satin-black-lace");
  assert.deepEqual(black,["v2-home-satin-black-lace","Чёрный атласный топ и шорты с цветочным кружевом","Дом"]);
  assert.ok(citySofiaWardrobe.some(([id])=>id==="v2-home-satin-cherry"));
  assert.match(cityMiniScript,/story\.active===true&&place\.id==="homebedroom"&&!\(selectedSofiaLook&&people\.length===1&&people\[0\]\.characterId===sofiaId\)/u);
});
