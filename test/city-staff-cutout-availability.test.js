import test from "node:test";
import assert from "node:assert/strict";
import {readCityResidentCutoutIds} from "../src/city-resident-cutouts.js";
const world="16161616-1616-4a16-8a16-161616161616",resident="25252525-2525-4a25-8a25-252525252525";
test("resident photo availability reads only scoped ID metadata and fails closed",async()=>{
 const ids=await readCityResidentCutoutIds(async(table,query)=>{
   assert.equal(table,"city_resident_cutouts");
   assert.deepEqual(query,{world_id:"eq."+world,select:"world_id,character_id",order:"character_id.asc",limit:"101"});
   return [{world_id:world,character_id:resident}];
 },world);
 assert.deepEqual(ids,[resident]);
 assert.deepEqual(await readCityResidentCutoutIds(async()=>[{world_id:"another",character_id:resident}],world),[]);
 assert.deepEqual(await readCityResidentCutoutIds(async()=>{throw Error()},world),[]);
 assert.deepEqual(await readCityResidentCutoutIds(()=>{throw Error("unexpected")},"spoofed"),[]);
});
