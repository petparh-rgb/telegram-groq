import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {cityCivicAsset,cityCivicPortrait,citySofiaCanonicalPortraitPath,citySofiaCanonicalPortraitUrl} from "../src/city-civic-art.js";
import {cityCharacterCutout,citySofiaAvatarLook,citySofiaCanonicalAvatarLook,isCityPortraitLook} from "../src/city-character-cutouts.js";
import {readPublicCityPortrait} from "../src/city-character-outfit.js";
import {citySofiaId} from "../src/city-sofia-wardrobe.js";

test("Sofia’s default badge and outfit generator read the exact owner-approved studio image",async()=>{
 const bytes=cityCivicAsset(citySofiaCanonicalPortraitPath);
 assert.equal(createHash("sha256").update(bytes).digest("hex"),"c3d1d855a50853b922913433635562f89f5fb871d96b07fa53e9a4f924be2a5e");
 assert.equal(cityCivicPortrait(citySofiaId,citySofiaCanonicalPortraitUrl),citySofiaCanonicalPortraitPath);
 assert.equal(cityCivicPortrait("other",citySofiaCanonicalPortraitUrl),null);
 assert.ok(isCityPortraitLook(citySofiaId,citySofiaCanonicalAvatarLook));
 assert.deepEqual(cityCharacterCutout(citySofiaId,citySofiaCanonicalAvatarLook).bytes,bytes);
 assert.deepEqual(cityCharacterCutout(citySofiaId,citySofiaAvatarLook).bytes,bytes);
 assert.equal(cityCharacterCutout("other",citySofiaCanonicalAvatarLook),null);
 const noNetwork=()=>{throw new Error("Canonical reference must use approved local bytes");};
 const ref=await readPublicCityPortrait(citySofiaCanonicalPortraitUrl,"https://db.example.org",noNetwork);
 assert.deepEqual(ref.bytes,bytes);
 assert.equal(await readPublicCityPortrait(citySofiaCanonicalPortraitUrl+"?not-canonical","https://db.example.org",noNetwork),null);
});
