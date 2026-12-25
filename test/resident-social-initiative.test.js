import test from "node:test";
import assert from "node:assert/strict";
import {proposeResidentSocialFollowUp} from "../src/living-world/resident-social-initiative.js";
import {advancePublicAppointmentLifecycle} from "../src/living-world/public-appointment-lifecycle.js";
const H=3600000, now=Date.parse("2026-12-11T09:00:00Z");
const worldId="world";
const roster=[{id:"r1",name:"Алина",age:27,initiative:10},{id:"r2",name:"Виктория",age:29,initiative:4},{id:"r3",name:"Макс",age:30,initiative:10},{id:"minor",name:"Юный",age:15,initiative:10}];
const world={per_character:{},living_world_social_experience:{version:1,items:[{worldId,eventKey:"lw-public-dialogue:world:"+"a".repeat(32),at:now-H,ids:["r1","r2"]}]}};
const propose=(w=world,options={})=>proposeResidentSocialFollowUp({world:w,worldId,characters:roster,cityMs:now,realMs:now,...options});
test("confirmed conversation yields ordinary scheduled follow-up with more initiative",()=>{
 const proposal=propose();
 assert.ok(proposal);
 assert.equal(proposal.host_id,"r1");
 assert.equal(proposal.guest_id,"r2");
 assert.ok(["coffee","walk","meal","shopping"].includes(proposal.activity));
 assert.ok(Date.parse(proposal.starts_at)>=now+3*H);
 assert.equal(propose({...world,living_world_social_experience:undefined}),null);
});
test("guest moods, vacations, refusal, and unconfirmed evidence block further invitations",()=>{
 assert.equal(propose({...world,per_character:{r2:{current_mood:"устала"}}}),null);
 assert.equal(propose({...world,per_character:{r1:{living_world_vacation_id:"away"}}}),null);
 assert.equal(propose({...world,living_world_public_invitations:{items:[{hostId:"r2",guestId:"r1",status:"declined",createdAt:new Date(now-48*H).toISOString()}]}}),null);
 assert.equal(propose({...world,living_world_social_experience:undefined},{outcomes:[{hostId:"r1",guestId:"r2",status:"unconfirmed",at:now-H,recordedAt:now-H}]}),null);
});
test("operational lifecycle commits invitation only, then separately resolves it",()=>{
 const tick=(w,t)=>advancePublicAppointmentLifecycle({world:w,worldId,characters:roster,cityMs:t,realMs:t});
 const invited=tick(world,now);
 assert.equal(invited.living_world_public_invitations.items[0].status,"pending");
 assert.deepEqual(invited.public_group_plans,[]);
 assert.equal(invited.living_world_public_appointment_outcomes,undefined);
 assert.equal(tick(invited,now+60000),invited);
 const answered=tick(invited,now+30*60000);
 assert.equal(answered.living_world_public_invitations.items[0].status,"accepted");
 assert.equal(answered.public_group_plans.length,1);
 assert.equal(answered.living_world_public_appointment_outcomes,undefined);
});
test("confirmed public meeting supports follow-up even without a dialogue record",()=>{
 const w={...world,living_world_social_experience:undefined};
 const proposal=propose(w,{outcomes:[{hostId:"r1",guestId:"r2",status:"met",at:now-H,recordedAt:now-H}]});
 assert.equal(proposal?.host_id,"r1");
 assert.equal(proposal?.guest_id,"r2");
 assert.equal(propose(w,{outcomes:[{hostId:"r1",guestId:"r2",status:"met",at:now-H,recordedAt:now+H}]}),null);
});
