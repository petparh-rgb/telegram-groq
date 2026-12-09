import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname,join} from "node:path";

const routes=new Map();
try{
  const path=dirname(createRequire(import.meta.url).resolve("three"));
  const names=["three.module.min.js","three.core.min.js"];
  const modules=names.map(name=>[name,readFileSync(join(path,name))]);
  const authored=["view.js","scene.js","room.js","sofia.js","venues.js","venues-outdoor.js","venues-home-work.js","venues-leisure.js","characters.js","sofia-v2.js"].map(name=>[name,readFileSync(new URL("./city-gym-3d/"+name,import.meta.url))]);
  for(const [name,bytes] of [...modules,...authored])routes.set("/city-gym-3d/"+name,bytes);
}catch{/* An installation without the optional renderer keeps the 2D city usable. */}
export const cityGym3DAvailable=routes.size===12;
export const cityGymAsset=path=>routes.get(path)??null;
