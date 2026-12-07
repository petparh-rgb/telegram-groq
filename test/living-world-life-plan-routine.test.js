import test from "node:test";
import assert from "node:assert/strict";
import {applyLifePlanRoutine} from "../src/living-world/life-plan-routine.js";
const cityMs=Date.parse("2026-12-07T17:00:00Z");
const base={locationId:"waterfront",activity:"Свободное время"};
const hint={plan_id:"a".repeat(32),kind:"learning",next_step:"practice",completed_steps:1,due_at:new Date(cityMs+86400000).toISOString()};
test("a practical milestone adapts an existing leisure opportunity without marking progress",()=>{
 const before=structuredClone(hint),r=applyLifePlanRoutine(base,{hint,cityMs});
 assert.equal(r.locationId,"cafe");assert.equal(r.lifePlanStep,"practice");assert.equal(r.lifePlanId,hint.plan_id);
 assert.deepEqual(hint,before);assert.equal(base.locationId,"waterfront");
});
test("obligations, explicit shifts, meetings, needs, expiry and unsupported steps override plans",()=>{
 for(const r of [null,{locationId:"home",activity:"Дома"},{locationId:"office",activity:"Рабочие дела"},{...base,meetingId:"m"},{...base,needKind:"rest"},{...base,scheduledZoneId:"parkpath"}])assert.equal(applyLifePlanRoutine(r,{hint,cityMs}),r);
 for(const patch of [{registered:true},{cityMs:Date.parse(hint.due_at)},{hint:{...hint,completed_steps:0}},{hint:{...hint,next_step:"review_progress"}},{hint:{...hint,kind:"unknown"}}])assert.equal(applyLifePlanRoutine(base,{hint,cityMs,...patch}),base);
});
