import test from "node:test";
import assert from "node:assert/strict";
import {cityCharacterCutout} from "../src/city-character-cutouts.js";
import {readCityResidentCutout} from "../src/city-resident-cutouts.js";
const world="92345678-1234-1234-1234-123456789abc";
const person="0129819b-5b1b-4509-bca6-8b4fc08f99ca";
const {bytes}=cityCharacterCutout(person);

test("resident sprite loader requests only the specific world, resident and checked transparent WebP",async()=>{
  let found={world_id:world,character_id:person,data_base64:bytes.toString("base64")};
  let calls=0;
  const db=async(table,query)=>{
    calls++;
    assert.equal(table,"city_resident_cutouts");
    assert.deepEqual(query,{world_id:"eq."+world,character_id:"eq."+person,select:"world_id,character_id,data_base64",limit:"1"});
    return found?[found]:[];
  };
  assert.deepEqual(await readCityResidentCutout(db,world,person),{bytes,contentType:"image/webp"});
  assert.equal(await readCityResidentCutout(db,"unscoped",person),null);
  found={...found,world_id:person};assert.equal(await readCityResidentCutout(db,world,person),null);
  found={...found,world_id:world,data_base64:Buffer.from("not a WebP").toString("base64")};
  assert.equal(await readCityResidentCutout(db,world,person),null);
  found=null;assert.equal(await readCityResidentCutout(db,world,person),null);
  assert.equal(calls,4);
});
