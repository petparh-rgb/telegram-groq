import test from "node:test";
import assert from "node:assert/strict";
import {cityMiniHtml,cityMiniScript} from "../src/city-mini-page.js";
test("destination offers walking and car with authenticated existing movement endpoints",()=>{
 assert.match(cityMiniHtml,/id="move-car"/);
 assert.match(cityMiniScript,/byId\("move-car"\)\.addEventListener\("click",\(\)=>travel\(true\)\)/);
 assert.match(cityMiniScript,/await walkTravel\(carState.parkingId\)/);
 assert.match(cityMiniScript,/await loadCar\("seat",false\)/);
 assert.match(cityMiniScript,/await loadCar\("drive",false\)/);
 assert.match(cityMiniScript,/await walkTravel\(target\)/);
 assert.match(cityMiniScript,/!data.moved\|\|data.currentId!==to/);
 assert.doesNotThrow(()=>new Function(cityMiniScript));
});