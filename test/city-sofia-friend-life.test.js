import test from "node:test";
import assert from "node:assert/strict";
import {advanceSofiaFriendLife,formatSofiaFriendConsequences,readSofiaFriendOutcomes} from "../src/living-world/sofia-friend-life.js";
import {sofiaFriendOptions,resolveSofiaFriends} from "../src/living-world/sofia-friends.js";
import {advancePublicInvitations} from "../src/living-world/public-invitations-bridge.js";
import {observePublicPlanPresence,readConfirmedPlanPresence} from "../src/living-world/live-activity.js";
import {advanceLivePublicMovement} from "../src/living-world/live-executor.js";

const H=3_600_000,M=60_000,D=24*H;
const t=Date.parse("2026-12-11T13:00:00Z");
const worldId="world-unit";
const characters=[{id:"sofia",name:"София",age:30},{id:"alina",name:"Алина",age:30},{id:"someone",name:"Мила",age:28}];
const iso=ms=>new Date(ms).toISOString();
const tick=(world,at,allowNegotiate=true)=>advanceSofiaFriendLife({world,worldId,characters,realMs:at,cityMs:at,allowNegotiate});
const outcome=(world,at)=>readSofiaFriendOutcomes({world,worldId,characters,cityMs:at});
const reaction=(world,at,actorId)=>formatSofiaFriendConsequences({world,worldId,characters,cityMs:at,actorId});
const planWorkout=(goalWorld,when=t)=>{
 const proposal={host_id:"sofia",guest_id:"alina",location_id:"gym",activity:"workout",starts_at:iso(when+4*H),ends_at:iso(when+5*H)};
 const setup=advancePublicInvitations({ledger:null,plans:[],proposals:[proposal],responses:[],characters,now:new Date(when)});
 assert.equal(setup.ledger.items[0]?.status,"pending");
 return {...goalWorld,living_world_public_invitations:setup.ledger,public_group_plans:setup.plans};
};
const motion=(world,at)=>advanceLivePublicMovement({world,worldId,roster:characters,realMs:at,cityMs:at,lastSimulatedAt:iso(t),expandedZones:true});
const observed=(world,at)=>observePublicPlanPresence({world,worldId,roster:characters,realMs:at,cityMs:at});

test("idle friends create a genuine invitation and decide later without an AI response",()=>{
 const invited=tick({per_character:{}},t);
 assert.equal(invited.changed,true);
 assert.equal(invited.world.living_world_public_invitations.items[0].status,"pending");
 assert.deepEqual(invited.world.public_group_plans,[]);
 assert.equal(tick(invited.world,t+5*M).changed,false);
 const accepted=tick(invited.world,t+30*M);
 assert.equal(accepted.world.living_world_public_invitations.items[0].status,"accepted");
 assert.equal(accepted.world.public_group_plans.length,1);
 assert.deepEqual(outcome(accepted.world,t+H),[]);
 const tired=tick({...invited.world,per_character:{[invited.world.living_world_public_invitations.items[0].guestId]:{current_mood:"устала"}}},t+30*M);
 assert.equal(tired.world.living_world_public_invitations.items[0].status,"declined");
 assert.deepEqual(tired.world.public_group_plans,[]);
});

test("accepted training guides two real gym trips; only verified co-arrival affects friendship",()=>{
 const start=t+4*H;
 const seed=planWorkout({per_character:{}});
 const agreed=tick(seed,t+30*M).world;
 assert.equal(agreed.public_group_plans[0]?.location_id,"gym");
 const waiting={...agreed,per_character:{
   sofia:{public_location_id:"mall",public_location_at:iso(start-5*M)},
   alina:{public_location_id:"mall",public_location_at:iso(start-5*M)},
 }};
 const departing=motion(waiting,start);
 assert.equal(departing.departures,2);
 assert.equal(observed(departing.world,start).observations,0);
 const arrived=motion(departing.world,start+5*M);
 assert.equal(arrived.arrivals,2);
 assert.equal(arrived.world.per_character.sofia.public_location_id,"gym");
 const checked=observed(arrived.world,start+5*M);
 assert.equal(checked.observations,1);
 assert.equal(readConfirmedPlanPresence({worldId,world:checked.world,plans:agreed.public_group_plans,realMs:start+5*M,cityMs:start+5*M}).length,1);
 const result=tick(checked.world,start+H,false).world;
 assert.equal(outcome(result,start+H)[0].status,"met");
 assert.match(reaction(result,start+H,"sofia"),/действительно были вместе/u);
 assert.equal(reaction(result,start+H,"someone"),"");
 assert.equal(tick(result,start+H,false).changed,false);
});

test("a confirmed solo arrival yields a later question, not a fictional conversation or accusation",()=>{
 const start=t+4*H;
 const accepted=tick(planWorkout({per_character:{}}),t+30*M).world;
 const onlySofia={...accepted,per_character:{sofia:{public_location_id:"mall",public_location_at:iso(start-5*M)}}};
 const departure=motion(onlySofia,start-5*M);
 const arrival=motion(departure.world,start);
 assert.equal(arrival.arrivals,1);
 const record=tick(arrival.world,start+H,false).world;
 assert.equal(outcome(record,start+H)[0].status,"waited");
 assert.match(reaction(record,start+H,"sofia"),/можешь спросить, что случилось/u);
 assert.equal(reaction(record,start+H,"alina"),"");
 assert.deepEqual(outcome(tick(accepted,start+H,false).world,start+H),[]);
});

test("two verified workouts build a habit; two recent wait-only workouts displace it",()=>{
 const f=resolveSofiaFriends(characters)[0];
 const row=(status,i)=>({hostId:"sofia",guestId:"alina",activity:"workout",locationId:"gym",status,at:t+i*D});
 assert.equal(sofiaFriendOptions(f,[row("met",0),row("met",1)],2)[0][1],"workout");
 assert.notEqual(sofiaFriendOptions(f,[row("met",0),row("met",1),row("waited",2),row("waited",3)],0)[0][1],"workout");
});
