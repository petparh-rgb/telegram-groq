import test from "node:test";
import assert from "node:assert/strict";
import {isCitySocialScene,readCitySocialArt} from "../src/city-social-art.js";
test("fictional gift and vacation artwork requires public-feed edition and the exact world row",async()=>{
 const keys=["gift-car-compact","gift-car-business","gift-car-luxury","vacation-coast","gift-flowers-order","gift-perfume-set","gift-photo-album"];
 for(const id of keys){
  assert.equal(isCitySocialScene(id,false),true,id);
  assert.equal(isCitySocialScene(id,true),false,id);
 }
 assert.equal(isCitySocialScene("unbound-world-photo",false),false);
 let called=0;
 const db=async(table,q)=>{
  called++;
  assert.equal(table,"city_social_art");
  assert.equal(q.world_id,"eq.world-a");
  assert.equal(q.scene_key,"eq.gift-car-compact");
  return [{world_id:"world-b",scene_key:"gift-car-compact",data_base64:"AAAA"}];
 };
 assert.equal(await readCitySocialArt(db,"world-a","gift-car-compact",true),null);
 assert.equal(called,0);
 assert.equal(await readCitySocialArt(db,"world-a","gift-car-compact",false),null);
 assert.equal(called,1);
});
