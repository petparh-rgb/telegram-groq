import test from "node:test";
import assert from "node:assert/strict";
import {citySofiaGymLacesLook,citySofiaWardrobe,citySofiaPoseLooks,isCitySofiaWardrobeLook} from "../src/city-sofia-wardrobe.js";
import {cityMiniHtml,cityMiniScript} from "../src/city-mini-page.js";

test("the verified laces cutout is a local pose, not an extra outfit or an arbitrary request",()=>{
 assert.ok(isCitySofiaWardrobeLook(citySofiaGymLacesLook));
 assert.equal(isCitySofiaWardrobeLook("wardrobe-v2-evening-red-mini-tie-laces"),false);
 assert.equal(citySofiaWardrobe.length,25);
 assert.ok(!citySofiaPoseLooks.includes(citySofiaGymLacesLook));
 assert.match(cityMiniHtml,/aria-label="Положение Софии в кадре" hidden/);
});

test("show Sofia's gym pose on the verified floor and same outfit; keep failure and unknown presence safe",()=>{
 assert.match(cityMiniScript,/current\?\.id==="gym"&&data\?\.currentId==="gym"&&locationWindow\.open/);
 assert.match(cityMiniScript,/list\.length===1&&list\[0\]\.characterId===sofiaId/);
 assert.match(cityMiniScript,/locationBackground\.getAttribute\("src"\)===venueArt\.get\("gym"\)\?\.src/);
 assert.match(cityMiniScript,/sofiaCutoutLook\(sofiaId,current\)==="wardrobe-v2-sport-black"/);
 assert.match(cityMiniScript,/void img\.decode\(\)\.then\(apply,fail\)/);
 assert.match(cityMiniScript,/Не удалось загрузить позу\. Оставил прежнюю\./);
 assert.match(cityMiniScript,/showSofiaGymLaces=false;gymPoseVersion\+\+;sofiaGymPose.hidden=true/);
 assert.doesNotThrow(()=>new Function(cityMiniScript));
});
