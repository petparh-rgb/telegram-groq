import test from "node:test";
import assert from "node:assert/strict";
import {advanceSocialCircles,readSocialCircleHints} from "../src/living-world/social-circles.js";
import {advanceJointPlans} from "../src/living-world/joint-life-plans.js";
import {groupPlanId} from "../src/city-group-plans.js";
const DAY=86400000,t=Date.parse("2026-12-07T12:00:00Z");
const characters=[{id:"a",name:"Алина",age:26},{id:"b",name:"София",age:27},{id:"c",name:"Артём",age:30},{id:"d",name:"Макс",age:30}];
const base={worldId:"w",characters,cityMs:t,realStart:t-DAY,realEnd:t,runKey:"worldlife:w:s:checkpoint"};
const proposal={member_ids:["a","b"],accepted_ids:["b","a"],theme:"walk",event_description:"Обе договорились создать круг для прогулок"};
function event(description,ids,at=t,n=0){
 return {world_id:"w",event_type:"offscreen",event_key:base.runKey+":event:"+n,description,participant_ids:ids,known_by:ids,occurred_at:new Date(at).toISOString()};
}
function meeting(at,status="completed",ids=["a","b"]){
 const r={participant_ids:ids,activity:"walk",location_id:"park",starts_at:new Date(at-3600000).toISOString(),ends_at:new Date(at).toISOString(),status};
 return {...r,plan_id:groupPlanId(r)};
}
const first=advanceJointPlans({...base,cityMs:t-2*DAY,verifiedResults:[meeting(t-2*DAY)]});
const joint=advanceJointPlans({...base,previous:first,verifiedResults:[meeting(t)]});
const args={...base,jointPlans:joint,proposals:[proposal],savedRows:[event(proposal.event_description,["a","b"])]};
const seed=()=>advanceSocialCircles(args);
test("repeated confirmed meetings are only an opportunity; formation needs unanimous agreement and saved evidence",()=>{
 assert.equal(seed().items.length,1);
 for(const patch of [{jointPlans:first},{jointPlans:null},{savedRows:[]},{savedRows:[{...args.savedRows[0],world_id:"other"}]},{proposals:[{...proposal,accepted_ids:["a"]}]},{occupiedIds:["b"]},{proposals:[{...proposal,member_ids:["a","d"],accepted_ids:["a","d"]}]}]){
  assert.equal(advanceSocialCircles({...args,...patch}).items.length,0);
 }
 assert.equal(advanceSocialCircles({...args,previous:seed()}).items.length,1);
});
test("traditions require two distinct verified meetings of the actual membership",()=>{
 const s=seed(),one=t+DAY,two=t+2*DAY;
 const a=advanceSocialCircles({...base,previous:s,cityMs:one,verifiedResults:[meeting(one,"unconfirmed"),meeting(one,"completed",["a","c"]),meeting(one)]});
 assert.equal(a.items[0].sessions.length,1);
 const b=advanceSocialCircles({...base,previous:a,cityMs:two,verifiedResults:[meeting(two),meeting(two)]});
 const hints=readSocialCircleHints({...base,previous:b,cityMs:two});
 assert.equal(hints[0].traditions[0].confirmed_sessions,2);
 assert.equal(readSocialCircleHints({...base,previous:b,cityMs:two,occupiedIds:["b"]}).length,0);
 assert.equal(readSocialCircleHints({...base,previous:b,cityMs:t+34*DAY})[0].dormant,true);
});
test("joining requires all members and newcomer, preserves identity; leaving is voluntary",()=>{
 const s=seed(),id=s.items[0].id,at=t+DAY;
 const join={circle_id:id,kind:"join",actor_id:"c",accepted_ids:["a","b","c"],event_description:"Все согласились принять Артёма"};
 const a={...base,previous:s,cityMs:at,realStart:t,realEnd:at,changes:[join],savedRows:[event(join.event_description,["a","b","c"],at,1)]};
 assert.deepEqual(advanceSocialCircles({...a,changes:[{...join,accepted_ids:["a","b"]}]}).items[0].members,["a","b"]);
 const b=advanceSocialCircles(a);assert.deepEqual(b.items[0].members,["a","b","c"]);assert.equal(b.items[0].id,id);
 const leave={circle_id:id,kind:"leave",actor_id:"b",event_description:"София сообщила, что выходит"};
 const next=t+2*DAY;
 const c=advanceSocialCircles({...base,previous:b,cityMs:next,realStart:at,realEnd:next,changes:[leave],savedRows:[event(leave.event_description,["a","b","c"],next,2)]});
 assert.deepEqual(c.items[0].members,["a","c"]);assert.equal(c.items[0].changes.length,3);
 const final=t+3*DAY,leave2={...leave,actor_id:"c",event_description:"Артём сообщил об уходе"};
 const d=advanceSocialCircles({...base,previous:c,cityMs:final,realStart:next,realEnd:final,changes:[leave2],savedRows:[event(leave2.event_description,["a","c"],final,3)]});
 assert.equal(d.items[0].status,"dissolved");assert.deepEqual(readSocialCircleHints({...base,previous:d,cityMs:final}),[]);
});
