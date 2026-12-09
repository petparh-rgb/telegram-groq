import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {cityGym3DAvailable,cityGymAsset} from "../src/city-gym-assets.js";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {createHealthServer} from "../src/health-server.js";
import {createSofia} from "../src/city-gym-3d/sofia.js";
import {createGymRoom} from "../src/city-gym-3d/room.js";
import {once} from "node:events";

test("3D gym room and Sofia are meshes with real depth",()=>{
  const room=createGymRoom(THREE), sofia=createSofia(THREE);
  const scene=new THREE.Scene();scene.add(room,sofia.group);scene.updateMatrixWorld(true);
  const size=new THREE.Box3().setFromObject(room).getSize(new THREE.Vector3());
  const person=new THREE.Box3().setFromObject(sofia.group), body=person.getSize(new THREE.Vector3());
  assert.ok(size.x>14&&size.y>3&&size.z>12);
  assert.ok(body.y>1.55&&body.y<2&&body.z>.18);
  assert.ok(Math.abs(person.min.y)<.06);
  let count=0;sofia.group.traverse(obj=>{if(obj.isMesh)count++;});
  assert.ok(count>=6);
  sofia.update(2);
});

test("3D modules are explicitly allowlisted and carry no world data",async()=>{
  assert.equal(cityGym3DAvailable,true);
  assert.equal(cityGymAsset("/city-gym-3d/not-a-module"),null);
  const handler=createCityMiniHandler({botToken:"test",allowedUsers:new Set(),isReady:()=>false});
  const server=createHealthServer(()=>({ready:false}),handler).listen(0,"127.0.0.1");
  await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  try {
    for(const name of ["view.js","room.js","sofia.js","three.module.min.js","three.core.min.js"]){
      const res=await fetch(url+"/city-gym-3d/"+name,{method:"HEAD"});
      assert.equal(res.status,200);
      assert.match(res.headers.get("content-type"),/^application\/javascript/);
      assert.ok(Number(res.headers.get("content-length"))>0);
    }
    assert.equal((await fetch(url+"/city-gym-3d/view.js",{method:"POST"})).status,405);
    assert.equal((await fetch(url+"/city-gym-3d/package.json")).status,404);
    assert.equal((await fetch(url+"/city-api")).status,401);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
