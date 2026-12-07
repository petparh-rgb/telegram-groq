import test from "node:test";
import assert from "node:assert/strict";
import {advanceJointPlans} from "../src/living-world/joint-life-plans.js";
import {advanceSocialCircles} from "../src/living-world/social-circles.js";
import {advanceCircleDynamics,readCircleDynamicsHints} from "../src/living-world/circle-dynamics.js";
import {groupPlanId} from "../src/city-group-plans.js";
const DAY=86400000,t=Date.parse("2026-12-07T12:00:00Z");
const characters=[{id:"a",name:"Алина",age:26},{id:"b",name:"София",age:27},{id:"c",name:"Артём",age:30},{id:"d",name:"Виктория",age:30}];
const base={worldId:"w",characters,cityMs:t,realStart:t-DAY,realEnd:t,runKey:"worldlife:w:s:checkpoint"};
function event(description,ids,at,n){
 return {world_id:"w",event_type:"offscreen",event_key:base.runKey+":event:"+n,description,participant_ids:ids,known_by:ids,occurred_at:new Date(at).toISOString()};
}
function meeting(at,ids,status="completed"){
 const r={participant_ids:ids,activity:"walk",location_id:"park",starts_at:new Date(at-3600000).toISOString(),ends_at:new Date(at).toISOString(),status};
 return {...r,plan_id:groupPlanId(r)};
}
const groups=[["a","b"],["b","c"]];
const j1=advanceJointPlans({...base,cityMs:t-4*DAY,verifiedResults:groups.map(ids=>meeting(t-4*DAY,ids))});
const j2=advanceJointPlans({...base,cityMs:t-2*DAY,previous:j1,verifiedResults:groups.map(ids=>meeting(t-2*DAY,ids))});
const proposal=(member_ids,n)=>({member_ids,accepted_ids:member_ids,theme:"walk",event_description:"Договорились создать круг "+n});
const p1=proposal(groups[0],1),p2=proposal(groups[1],2);
const c1=advanceSocialCircles({...base,jointPlans:j2,cityMs:t-DAY,proposals:[p1],savedRows:[event(p1.event_description,p1.member_ids,t-DAY,0)]});
const circles=advanceSocialCircles({...base,previous:c1,jointPlans:j2,proposals:[p2],savedRows:[event(p2.event_description,p2.member_ids,t,1)]});
const args={...base,circles,cityMs:t+DAY,realStart:t,realEnd:t+DAY};
const members=["a","b","c"],circle_ids=circles.items.map(c=>c.id);
const hint=(previous,patch={})=>readCircleDynamicsHints({...args,previous,...patch})[0];
test("intersecting circles are opportunities only, and meetings require exact completed result",()=>{
 assert.equal(circles.items.length,2);
 assert.deepEqual(hint(null).shared_member_ids,["b"]);
 assert.equal(hint(null).confirmed_joint_meetings,0);
 for(const verifiedResults of [[],[meeting(t+DAY,members,"unconfirmed")],[meeting(t+DAY,["a","b"])],[meeting(t-DAY,members)]]){
  assert.equal(advanceCircleDynamics({...args,verifiedResults}).items.length,0);
 }
 const result=meeting(t+DAY,members);
 const s=advanceCircleDynamics({...args,verifiedResults:[result,result]});
 assert.equal(s.items.length,1);assert.equal(hint(s).confirmed_joint_meetings,1);
 assert.deepEqual(advanceCircleDynamics({...args,previous:s,verifiedResults:[result]}),s);
});
test("disagreement requires saved exact group event; a meeting does not resolve it",()=>{
 const proposal={circle_ids,participant_ids:members,kind:"disagreement",event_description:"Все обсудили разногласие о месте встречи"};
 const e=event(proposal.event_description,members,t+DAY,2);
 for(const patch of [{savedRows:[]},{savedRows:[{...e,known_by:["a","b"]}]},{savedRows:[{...e,world_id:"other"}]},{occupiedIds:["c"]}]){
  assert.equal(advanceCircleDynamics({...args,proposals:[proposal],savedRows:[e],...patch}).items.length,0);
 }
 const s=advanceCircleDynamics({...args,proposals:[proposal],savedRows:[e]});
 assert.equal(hint(s).unresolved_disagreement,true);
 const next=advanceCircleDynamics({...args,previous:s,cityMs:t+2*DAY,verifiedResults:[meeting(t+2*DAY,members)]});
 assert.equal(hint(next,{cityMs:t+2*DAY}).unresolved_disagreement,true);
});
test("reconciliation must follow a recorded disagreement and not affect other groups",()=>{
 const conflict={circle_ids,participant_ids:members,kind:"disagreement",event_description:"Возник спор о прогулке"};
 const peace={...conflict,kind:"reconciliation",event_description:"Все обсудили спор и нашли компромисс"};
 const s=advanceCircleDynamics({...args,proposals:[conflict],savedRows:[event(conflict.event_description,members,t+DAY,2)]});
 const nextArgs={...args,cityMs:t+2*DAY,realStart:t+DAY,realEnd:t+2*DAY,proposals:[peace],savedRows:[event(peace.event_description,members,t+2*DAY,3)]};
 assert.equal(advanceCircleDynamics(nextArgs).items.length,0);
 const next=advanceCircleDynamics({...nextArgs,previous:s});
 assert.equal(hint(next,{cityMs:t+2*DAY}).unresolved_disagreement,false);
 assert.equal(next.items.length,2);
 assert.equal(readCircleDynamicsHints({...args,previous:next,cityMs:t+2*DAY,occupiedIds:["a"]}).length,0);
});
