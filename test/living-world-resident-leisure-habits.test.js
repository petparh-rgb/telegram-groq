import test from "node:test";
import assert from "node:assert/strict";
import {recordLeisureArrival,readLeisureHabits,summarizeLeisureHabits} from "../src/living-world/resident-leisure-habits.js";
const cityMs=Date.parse("2026-12-07T18:00:00Z");
const visit={destinationId:"cafe",locationId:"cafe",activity:"Свободное время",cityMs};
test("count only the final optional destination, once per city day",()=>{
 for(const patch of [{destinationId:"park"},{activity:"Рабочие дела"},{meetingId:"meeting"},{privateExit:true},{locationId:"office",destinationId:"office"}])assert.equal(recordLeisureArrival(undefined,{...visit,...patch}),undefined);
 const first=recordLeisureArrival(undefined,visit);
 assert.equal(first.visits.length,1);assert.equal(recordLeisureArrival(first,visit),first);
 assert.deepEqual(summarizeLeisureHabits(first,cityMs),[]);
 const next=recordLeisureArrival(first,{...visit,cityMs:cityMs+86400000});
 assert.deepEqual(summarizeLeisureHabits(next,cityMs+86400000),[{locationId:"cafe",days:2}]);
 assert.equal(first.visits.length,1);
});
test("reject malformed, future and old observations and deduplicate historical visits",()=>{
 const value={version:1,visits:[{locationId:"cafe",cityDay:"2026-12-07"},{locationId:"cafe",cityDay:"2026-12-07"},{locationId:"home",cityDay:"2026-12-07"},{locationId:"park",cityDay:"2026-12-08"},{locationId:"mall",cityDay:"2026-10-01"}]};
 assert.deepEqual(readLeisureHabits(value,cityMs),[{locationId:"cafe",cityDay:"2026-12-07"}]);
 assert.deepEqual(readLeisureHabits({...value,version:2},cityMs),[]);
});
