import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {cityGym3DAvailable,cityGymAsset} from "../src/city-gym-assets.js";
import {createCityMiniHandler} from "../src/city-mini-server.js";
import {createHealthServer} from "../src/health-server.js";
import {CITY_LOCATIONS,STRIP_CLUB_ROOM_IDS} from "../src/city-navigation.js";
import {createCityVenue3D,cityResidentStyle} from "../src/city-gym-3d/venues.js";
import {createCityResident} from "../src/city-gym-3d/characters.js";
import {once} from "node:events";

const geometryCounts=group=>{
  let nodes=0,triangles=0;
  group.traverse(o=>{
    if(!o.isMesh||!o.geometry)return;
    nodes++;
    triangles+=(o.geometry.index?.count??o.geometry.getAttribute("position").count)/3*(o.isInstancedMesh?o.count:1);
  });
  return {nodes,triangles};
};
const dispose=group=>{
  const gs=new Set(),ms=new Set();
  group.traverse(o=>{
    if(o.geometry)gs.add(o.geometry);
    for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)ms.add(m);
  });
  for(const g of gs)g.dispose();
  for(const m of ms)m.dispose();
};

test("every 3D-enabled City location and room has bounded true-volume geometry",()=>{
  const locations=CITY_LOCATIONS.filter(l=>!STRIP_CLUB_ROOM_IDS.includes(l.id));
  assert.equal(locations.length,87);
  for(const location of locations){
    const venue=createCityVenue3D(THREE,location);
    venue.group.updateMatrixWorld(true);
    const size=new THREE.Box3().setFromObject(venue.group).getSize(new THREE.Vector3());
    const {nodes,triangles}=geometryCounts(venue.group);
    assert.ok(size.x>5&&size.y>1.3&&size.z>5,location.id);
    assert.ok(nodes>=4&&nodes<=190&&triangles>50&&triangles<125000,location.id+": "+nodes+" / "+triangles);
    dispose(venue.group);
  }
  assert.equal(cityResidentStyle({id:"gymshower",parent:"gym"}),"sport");
  assert.equal(cityResidentStyle({id:"clubdance"}),"evening");
  assert.equal(cityResidentStyle({id:"resthall",parent:"restaurant"}),"evening");
  assert.equal(cityResidentStyle({id:"homebedroom",parent:"home"}),"home");
  assert.equal(cityResidentStyle({id:"bank"}),"formal");
});

test("named residents and new residents have finite, volumetric, wearable 3D models",()=>{
  const roster=["Макс","София","Алина","Виктория","Дарья","Артём","Дмитрий","Илья","Влад","Марк","Роман","Анна","Сюзи","Тестовый житель"];
  for(const [i,name] of roster.entries()){
    const style=name==="София"?"evening":i%2?"sport":"default";
    const person=createCityResident(THREE,{id:"fixture-"+i,name},{style});
    person.group.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(person.group), dim=box.getSize(new THREE.Vector3());
    assert.ok(Math.abs(box.min.y)<.06&&dim.y>1.41&&dim.y<2.1&&dim.z>.12,name);
    const {nodes,triangles}=geometryCounts(person.group);
    assert.ok(nodes>=3&&nodes<120&&triangles>100&&triangles<70000,name+": "+nodes+" / "+triangles);
    person.update?.(2);
    dispose(person.group);
  }
});

test("3D modules are explicitly allowlisted and carry no world data",async()=>{
  assert.equal(cityGym3DAvailable,true);
  assert.equal(cityGymAsset("/city-gym-3d/not-a-module"),null);
  const handler=createCityMiniHandler({botToken:"test",allowedUsers:new Set(),isReady:()=>false});
  const server=createHealthServer(()=>({ready:false}),handler).listen(0,"127.0.0.1");
  await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  try {
    for(const name of ["view.js","scene.js","room.js","sofia.js","sofia-v2.js","venues.js","venues-home-work.js","venues-leisure.js","venues-outdoor.js","characters.js","three.module.min.js","three.core.min.js"]){
      const res=await fetch(url+"/city-gym-3d/"+name,{method:"HEAD"});
      assert.equal(res.status,200);
      assert.match(res.headers.get("content-type"),/^application\/javascript/);
      assert.ok(Number(res.headers.get("content-length"))>0);
    }
    assert.equal((await fetch(url+"/city-gym-3d/scene.js",{method:"POST"})).status,405);
    assert.equal((await fetch(url+"/city-gym-3d/package.json")).status,404);
    assert.equal((await fetch(url+"/city-api")).status,401);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
