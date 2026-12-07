import test from "node:test";
import assert from "node:assert/strict";
import {advanceJointPlans,readJointPlanHints} from "../src/living-world/joint-life-plans.js";
import {groupPlanId} from "../src/city-group-plans.js";
const DAY=86400000,t=Date.parse("2026-12-07T12:00:00Z");
const characters=[{id:"a",name:"Алина",age:26},{id:"b",name:"Виктория",age:27},{id:"c",name:"Артём",age:30},{id:"d",name:"Макс",age:30}];
const base={worldId:"w",characters,cityMs:t,realStart:t-DAY,realEnd:t,runKey:"worldlife:w:s:checkpoint"};
const proposal={participant_ids:["a","b"],accepted_ids:["b","a"],activity:"walk",cadence_days:3,duration_days:14,event_description:"Обе согласились гулять каждые три дня"};
const event={world_id:"w",event_type:"offscreen",event_key:base.runKey+":event:0",description:proposal.event_description,participant_ids:["a","b"],known_by:["a","b"],occurred_at:new Date(t).toISOString()};
const seed=()=>advanceJointPlans({...base,proposals:[proposal],savedRows:[event]});
function meeting(at,status="completed",ids=["a","b"]){
 const r={participant_ids:ids,activity:"walk",location_id:"park",starts_at:new Date(at-3600000).toISOString(),ends_at:new Date(at).toISOString(),status};
 return {...r,plan_id:groupPlanId(r)};
}
test("joint plan requires all explicit acceptances and unique saved scoped event",()=>{
 const s=seed();assert.equal(s.items.length,1);assert.equal(s.items[0].nextAt,t+3*DAY);
 for(const patch of [{savedRows:[]},{savedRows:[event,event]},{savedRows:[{...event,world_id:"other"}]},{occupiedIds:["a"]},{proposals:[{...proposal,accepted_ids:["a"]}]},{savedRows:[{...event,known_by:["a"]}]}]){
  assert.equal(advanceJointPlans({...base,proposals:[proposal],savedRows:[event],...patch}).items.length,0);
 }
 assert.equal(advanceJointPlans({...base,previous:s,proposals:[proposal],savedRows:[event]}).items.length,1);
});
test("arrival and cancellation are not completion; confirmed meetings advance only once",()=>{
 const s=seed(),at=t+3*DAY;
 const args={...base,previous:s,cityMs:at};
 for(const verifiedResults of [[],[meeting(at,"unconfirmed")],[meeting(at,"cancelled")],[meeting(at,"completed",["a","c"])]])assert.equal(advanceJointPlans({...args,verifiedResults}).items[0].meetingIds.length,0);
 const next=advanceJointPlans({...args,verifiedResults:[meeting(at)]});
 assert.equal(next.items[0].meetingIds.length,1);assert.equal(next.items[0].nextAt,t+6*DAY);
 assert.deepEqual(advanceJointPlans({...args,previous:next,verifiedResults:[meeting(at)]}),next);
 const later=advanceJointPlans({...args,previous:next,cityMs:t+6*DAY,verifiedResults:[meeting(t+6*DAY)]});
 assert.equal(readJointPlanHints({...base,cityMs:t+6*DAY,previous:later}).interests[0].confirmed_sessions,2);
 assert.equal(readJointPlanHints({...base,cityMs:t+6*DAY,previous:later,occupiedIds:["a"]}).plans.length,0);
});
test("withdrawal requires a new group event and stops future suggestions",()=>{
 const s=seed(),description="Алина сообщила, что прекращает регулярные прогулки";
 const cancellation={plan_id:s.items[0].id,actor_id:"a",event_description:description};
 const args={...base,previous:s,cancellations:[cancellation],cityMs:t+DAY,realStart:t,realEnd:t+DAY};
 assert.equal(advanceJointPlans(args).items[0].status,"active");
 const next=advanceJointPlans({...args,savedRows:[{...event,event_key:base.runKey+":event:1",description,occurred_at:new Date(t+DAY).toISOString()}]});
 assert.equal(next.items[0].status,"cancelled");assert.deepEqual(readJointPlanHints({...base,previous:next,cityMs:t+DAY}).plans,[]);
});
