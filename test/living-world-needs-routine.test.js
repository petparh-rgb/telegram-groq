import test from "node:test";
import assert from "node:assert/strict";
import {applyNeedsRoutine} from "../src/living-world/needs-routine.js";
const cityMs=Date.parse("2026-12-07T18:00:00Z");
const base={locationId:"cafe",activity:"Свободное время"};
const needs={version:1,updatedAt:cityMs,rest:80,recreation:70,social:90};
test("high committed rest need selects quiet public leisure without modifying the need state",()=>{
 const before=structuredClone(needs);
 assert.deepEqual(applyNeedsRoutine(base,{needs,cityMs}),{...base,locationId:"park",parentLocationId:null,scheduledZoneId:null,needKind:"rest"});
 assert.deepEqual(needs,before);
 const habits={version:1,visits:[{locationId:"waterfront",cityDay:"2026-12-06"},{locationId:"waterfront",cityDay:"2026-12-07"}]};
 assert.equal(applyNeedsRoutine(base,{needs,habits,cityMs}).locationId,"waterfront");
 assert.equal(applyNeedsRoutine(base,{needs:{...needs,rest:20,recreation:85},cityMs}).needKind,"recreation");
});
test("preserve obligations, meetings, explicit registered zones and unknown or stale needs",()=>{
 for(const r of [null,{locationId:"home",activity:"Дома по расписанию"},{locationId:"office",activity:"Рабочие дела"},{...base,meetingId:"m"},{...base,scheduledZoneId:"cafecounter"}])assert.equal(applyNeedsRoutine(r,{needs,cityMs}),r);
 for(const n of [undefined,{...needs,rest:20,recreation:20},{...needs,updatedAt:cityMs+1},{...needs,updatedAt:cityMs-25*3600000},{...needs,rest:101}])assert.equal(applyNeedsRoutine(base,{needs:n,cityMs}),base);
});
