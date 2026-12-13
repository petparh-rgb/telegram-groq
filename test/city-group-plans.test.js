import test from "node:test";
import assert from "node:assert/strict";
import {mergePublicGroupPlans,readPublicGroupPlans,projectPublicGroupPlans,groupPlanId,resolvePublicGroupPlans,mergePublicPlanResults,projectPublicPlanResults} from "../src/city-group-plans.js";
const roster=[{id:"s",name:"София",age:27},{id:"d",name:"Дмитрий",age:29},{id:"a",name:"Анна",age:17},{id:"m",name:"Макс",age:35}];
const now=new Date("2026-12-07T18:00:00Z");
const base={participant_ids:["s","d"],location_id:"cafe",activity:"coffee",starts_at:"2026-12-07T19:00:00Z",ends_at:"2026-12-07T20:00:00Z"};
test("joint plans accept only known adult participants, public locations and non-conflicting intervals",()=>{
 const plans=mergePublicGroupPlans([],[
   {...base,participant_ids:["s","a"]},{...base,participant_ids:["s","m"]},
   {...base,location_id:"home"},{...base,activity:"secret"},
   {...base,starts_at:"2026-12-07T16:30:00Z",ends_at:"2026-12-07T19:00:00Z"},
   {...base,starts_at:"2026-12-08T10:00:00Z",ends_at:"2026-12-08T11:00:00Z"},
   {...base,private_note:"never exposed"},base,{...base,location_id:"restaurant",activity:"meal"}
 ],roster,now);
 assert.equal(plans.length,1);assert.deepEqual(plans[0].participant_ids,["d","s"]);
 assert.equal(plans[0].private_note,undefined);
 assert.deepEqual(mergePublicGroupPlans(plans,[base],roster,now),plans);
 const rows=projectPublicGroupPlans(plans,roster,now);
 assert.equal(rows.length,2);assert.equal(rows[0].kind,"group_plan");
 assert.deepEqual(rows[0].companions,["София"]);
 assert.deepEqual(projectPublicGroupPlans(plans,roster,now,{active:true,occupiedIds:["s"]}),[]);
 assert.deepEqual(readPublicGroupPlans(plans,roster,new Date("2026-12-07T20:01:00Z")),[]);
 assert.deepEqual(projectPublicGroupPlans(plans,roster,new Date("2026-12-07T20:01:00Z")),[]);
});

test("ended plans need an explicit matching simulated event, not merely elapsed time",()=>{
 const plan=mergePublicGroupPlans([],[base],roster,now)[0],id=groupPlanId(plan);
 const later=new Date("2026-12-07T20:30:00Z");
 const decision={plan_id:id,status:"completed",event_description:"Встреча за кофе состоялась"};
 const event={description:decision.event_description,participant_ids:["s","d"],occurred_at:"2026-12-07T19:30:00Z"};
 assert.deepEqual(resolvePublicGroupPlans([plan],[decision],[event],now),[]);
 for(const events of [[],[{...event,participant_ids:["s"]}],[{...event,occurred_at:"2026-12-07T18:30:00Z"}]])assert.equal(resolvePublicGroupPlans([plan],[decision],events,later)[0].status,"unconfirmed");
 assert.equal(resolvePublicGroupPlans([plan],[decision,decision],[event],later)[0].status,"unconfirmed");
 const confirmed=resolvePublicGroupPlans([plan],[decision],[event],later);
 assert.equal(confirmed[0].status,"completed");
 assert.equal(confirmed[0].event_description,undefined);
 assert.equal(resolvePublicGroupPlans([plan],[{plan_id:id,status:"cancelled"}],[],later)[0].status,"cancelled");
 const history=mergePublicPlanResults(confirmed,confirmed,roster,later);
 assert.equal(history.length,1);
 assert.equal(projectPublicPlanResults(history,roster,later).length,2);
 assert.deepEqual(projectPublicPlanResults(history,roster,later,{active:true,occupiedIds:["s"]}),[]);
 assert.deepEqual(projectPublicPlanResults(history,roster,new Date("2026-12-09T20:30:00Z")),[]);
});

test("editing a participant schedule does not erase a recorded group result",()=>{
 const plan=mergePublicGroupPlans([],[base],roster,now)[0];
 const later=new Date("2026-12-07T20:30:00Z");
 const history=resolvePublicGroupPlans([plan],[],[],later);
 const changedRoster=roster.map(c=>c.id==="d"?{...c,citySchedule:{schedule_days:[1],schedule_start:19,schedule_end:21,schedule_location:"center",schedule_activity:"Работа"}}:c);
 assert.deepEqual(readPublicGroupPlans([plan],changedRoster,now),[]);
 assert.equal(mergePublicPlanResults(history,[],changedRoster,later).length,1);
});

test("occupied residents cannot receive new background agreements but keep existing plans",()=>{
 const existing=mergePublicGroupPlans([],[base],roster,now);
 const later={...base,starts_at:"2026-12-07T21:00:00Z",ends_at:"2026-12-07T22:00:00Z"};
 assert.equal(mergePublicGroupPlans([], [base],roster,now,{occupiedIds:["s"]}).length,0);
 assert.deepEqual(mergePublicGroupPlans(existing,[later],roster,now,{occupiedIds:["s"]}),existing);
 assert.equal(mergePublicGroupPlans(existing,[later],roster,now,{occupiedIds:[]}).length,2);
 assert.deepEqual(mergePublicGroupPlans(existing,[later],roster,now,{occupiedIds:null}),existing);
});

test("meeting completion rejects duplicate participants, conflicting places and events at the exclusive end",()=>{
 const plan=mergePublicGroupPlans([],[base],roster,now)[0],id=groupPlanId(plan);
 const later=new Date("2026-12-07T20:30:00Z");
 const decision={plan_id:id,status:"completed",event_description:"Встреча за кофе состоялась"};
 const event={description:decision.event_description,participant_ids:["s","d"],occurred_at:"2026-12-07T19:30:00Z",location_id:"cafe",event_key:"event-1"};
 const resolve=events=>resolvePublicGroupPlans([plan],[decision],events,later)[0].status;
 assert.equal(resolve([event]),"completed");
 assert.equal(resolve([event,{...event}]),"completed");
 for(const events of [[{...event,participant_ids:["s","s","d"]}],[{...event,location_id:"park"}],[{...event,occurred_at:plan.ends_at}],[event,{...event,event_key:"event-2"}],[event,{...event,occurred_at:"2026-12-07T19:45:00Z"}]])assert.equal(resolve(events),"unconfirmed");
});

test("strict meeting results require scoped presence followed by a participant-known event",()=>{
 const plan=mergePublicGroupPlans([],[base],roster,now)[0],id=groupPlanId(plan),later=new Date("2026-12-07T20:30:00Z");
 const decision={plan_id:id,status:"completed",event_description:"Обсудили рабочие планы"};
 const event={description:decision.event_description,participant_ids:["s","d"],known_by:["s","d"],occurred_at:"2026-12-07T19:40:00Z"};
 const proof={plan_id:id,participant_ids:["d","s"],location_id:"cafe",observed_city_at:"2026-12-07T19:30:00Z"};
 const result=(e,p)=>resolvePublicGroupPlans([plan],[decision],[e],later,{presenceEvidence:p})[0].status;
 assert.equal(result(event,[proof]),"completed");
 for(const p of [[],[{...proof,location_id:"park"}],[{...proof,participant_ids:["d","x"]}],[proof,proof]])assert.equal(result(event,p),"unconfirmed");
 assert.equal(result({...event,occurred_at:"2026-12-07T19:20:00Z"},[proof]),"unconfirmed");
 assert.equal(result({...event,known_by:["d","s","x"]},[proof]),"unconfirmed");
});

test("calendar distinguishes confirmed presence from dialogue and rejects mismatched proof",async()=>{
 const {projectPublicPlanResults,groupPlanId}=await import("../src/city-group-plans.js");
 const {readPublicAppointmentPresence}=await import("../src/living-world/public-appointment-lifecycle.js");
 const roster=[{id:"s",name:"София",age:29},{id:"m",name:"Михаил",age:36}];
 const planned={starts_at:"2027-01-01T17:00:00.000Z",ends_at:"2027-01-01T18:00:00.000Z",location_id:"cafe",activity:"coffee",participant_ids:["m","s"]};
 const row={...planned,plan_id:groupPlanId(planned),status:"unconfirmed",resolved_at:"2027-01-01T18:30:00.000Z"};
 const now=new Date("2027-01-01T19:00:00Z");
 const proof={planId:row.plan_id,status:"met",hostId:"s",guestId:"m",locationId:"cafe",at:Date.parse(planned.ends_at),recordedAt:100};
 const world={living_world_public_appointment_outcomes:{version:1,worldId:"city-a",items:[proof]}};
 const matches=readPublicAppointmentPresence({world,worldId:"city-a",cityMs:+now,realMs:100});
 assert.equal(matches.length,1);
 const display=(result,items)=>projectPublicPlanResults([result],roster,now,{},items).map(p=>p.status);
 assert.deepEqual(display(row,matches),["presence_confirmed","presence_confirmed"]);
 assert.deepEqual(display(row,[{...proof,guestId:"other"}]),["unconfirmed","unconfirmed"]);
 assert.deepEqual(display({...row,status:"cancelled"},matches),["cancelled","cancelled"]);
 assert.deepEqual(readPublicAppointmentPresence({world,worldId:"city-b",cityMs:+now,realMs:100}),[]);
 assert.deepEqual(readPublicAppointmentPresence({world,worldId:"city-a",cityMs:+now,realMs:99}),[]);
});
